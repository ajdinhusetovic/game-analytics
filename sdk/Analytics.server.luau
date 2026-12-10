-- Install as a Script in ServerScriptService and enable Allow HTTP Requests.
-- Collects session telemetry only. Keep this script and its ingestion key server-side.
-- Download it pre-configured from the Signal dashboard: Games → Register a game.
local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local API_URL = "https://YOUR-SERVICE.onrender.com/api/events"
local INGEST_KEY = "REPLACE_WITH_INGEST_KEY"
local MAX_QUEUE = 1000
local queue = {}
local sessions = {}
local flushing = false
local closing = false
local enabled = true
local failures = 0
local nextAttempt = 0
local batchLimit = 100
local lastOverflowWarning = -math.huge
local serverId = game.JobId ~= "" and game.JobId or HttpService:GenerateGUID(false)
local function emit(player, kind)
 if not enabled then return end
 local session = sessions[player]
 if not session then return end
 if #queue >= MAX_QUEUE then
  table.remove(queue, 1)
  if os.clock() - lastOverflowWarning > 30 then
   warn("[Analytics] Buffer full: oldest events dropped. Collection is incomplete.")
   lastOverflowWarning = os.clock()
  end
 end
 table.insert(queue, {
  eventId = HttpService:GenerateGUID(false), sessionId = session.id,
  playerId = tostring(player.UserId), type = kind,
  occurredAt = DateTime.now():ToIsoDate(), elapsedSeconds = math.floor(os.clock() - session.started),
 })
end
local function removeSent(events)
 local ids = {}
 for _, event in events do ids[event.eventId] = true end
 local remaining = {}
 for _, event in queue do if not ids[event.eventId] then table.insert(remaining, event) end end
 queue = remaining
end
local function retryAfter(response)
 failures += 1
 local delay = math.min(60, 2 ^ math.min(failures, 6)) + math.random()
 if response and response.Headers then
  local seconds = tonumber(response.Headers["retry-after"] or response.Headers["Retry-After"])
  if seconds then delay = math.max(delay, math.clamp(seconds, 0, 300)) end
 end
 nextAttempt = os.clock() + delay
end
local function flush()
 if not enabled or flushing or #queue == 0 or os.clock() < nextAttempt then return end
 flushing = true
 local events = {}
 for i = 1, math.min(#queue, batchLimit) do events[i] = queue[i] end
 local ok, response = pcall(function()
  return HttpService:RequestAsync({
   Url = API_URL, Method = "POST",
   Headers = {["Content-Type"] = "application/json", ["X-API-Key"] = INGEST_KEY},
   Body = HttpService:JSONEncode({schemaVersion = 1, universeId = tostring(game.GameId),
    placeId = tostring(game.PlaceId), serverId = serverId,
    environment = RunService:IsStudio() and "studio" or "production", events = events}),
  })
 end)
 local status = ok and response.StatusCode or 0
 if ok and response.Success then
  local decoded, ack = pcall(function() return HttpService:JSONDecode(response.Body) end)
  if decoded and type(ack) == "table" and ack.acknowledged == true
   and type(ack.accepted) == "number" and type(ack.rejected) == "table"
   and ack.accepted + #ack.rejected == #events then
   removeSent(events)
   if #ack.rejected > 0 then
    warn("[Analytics] Rejected events removed:", #ack.rejected, "Check event schema and server clock. Collection is incomplete.")
   end
   failures = 0
   nextAttempt = 0
   batchLimit = 100
  else
   retryAfter(response)
   warn("[Analytics] Unexpected acknowledgement; events retained for retry.")
  end
 elseif status == 401 or status == 403 or status == 404 then
  enabled = false
  queue = {}
  warn("[Analytics] Uploads stopped. Check API URL, INGEST_KEY, and configured universe ID. Status:", status)
 elseif status == 413 or status == 409 then
  if #events > 1 then
   batchLimit = math.max(1, math.floor(#events / 2))
  else
   removeSent(events)
   batchLimit = 100
   warn("[Analytics] Permanently invalid event removed. Status:", status)
  end
  nextAttempt = 0
 elseif status >= 400 and status < 500 and status ~= 408 and status ~= 429 then
  removeSent(events)
  nextAttempt = 0
  warn("[Analytics] Invalid batch removed; new collection can continue. Status:", status)
 else
  retryAfter(ok and response or nil)
  warn("[Analytics] Temporary upload failure; queued for retry. Status:", status)
 end
 flushing = false
end
local function joined(player)
 if closing or sessions[player] then return end
 sessions[player] = {id = HttpService:GenerateGUID(false), started = os.clock()}
 emit(player, "join")
 task.spawn(flush)
end
Players.PlayerAdded:Connect(joined)
Players.PlayerRemoving:Connect(function(player)
 emit(player, "leave")
 sessions[player] = nil
 task.spawn(flush)
end)
for _, player in Players:GetPlayers() do joined(player) end
task.spawn(function()
 local nextHeartbeat = os.clock() + 30
 while not closing do
  task.wait(1)
  if closing then break end
  if os.clock() >= nextHeartbeat then
   for player in sessions do emit(player, "heartbeat") end
   nextHeartbeat = os.clock() + 30
  end
  flush()
 end
end)
game:BindToClose(function()
 closing = true
 for player in sessions do emit(player, "leave") end
 local deadline = os.clock() + 25
 while enabled and (#queue > 0 or flushing) and os.clock() < deadline do
  flush()
  task.wait(0.2)
 end
 if #queue > 0 then warn("[Analytics] Shutdown deadline reached. Unsent events:", #queue) end
end)
