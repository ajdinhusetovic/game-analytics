-- Install as a Script in ServerScriptService. Enable Allow HTTP Requests.
-- Server-only: never place this script or its credential in ReplicatedStorage.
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
local failures = 0
local nextAttempt = 0
local serverId = game.JobId ~= "" and game.JobId or HttpService:GenerateGUID(false)
local function emit(player, kind)
 local session = sessions[player]
 if not session then return end
 if #queue >= MAX_QUEUE then
  table.remove(queue, 1)
  warn("[Analytics] Buffer full; oldest event dropped")
 end
 table.insert(queue, {
  eventId = HttpService:GenerateGUID(false), sessionId = session.id,
  playerId = tostring(player.UserId), type = kind,
  occurredAt = DateTime.now():ToIsoDate(), elapsedSeconds = math.floor(os.clock() - session.started),
 })
end
local function flush()
 if flushing or #queue == 0 or os.clock() < nextAttempt then return end
 flushing = true
 local events = {}
 for i = 1, math.min(#queue, 100) do events[i] = queue[i] end
 local ok, response = pcall(function()
  return HttpService:RequestAsync({
   Url = API_URL, Method = "POST",
   Headers = {["Content-Type"] = "application/json", ["X-API-Key"] = INGEST_KEY},
   Body = HttpService:JSONEncode({schemaVersion = 1, universeId = tostring(game.GameId),
    placeId = tostring(game.PlaceId), serverId = serverId,
    environment = RunService:IsStudio() and "studio" or "production", events = events}),
  })
 end)
 if ok and response.Success then
  local sent = {}
  for _, event in events do sent[event.eventId] = true end
  local remaining = {}
  for _, event in queue do if not sent[event.eventId] then table.insert(remaining, event) end end
  queue = remaining
  failures = 0
  nextAttempt = 0
 else
  failures += 1
  nextAttempt = os.clock() + math.min(60, 2 ^ math.min(failures, 6)) + math.random()
  warn("[Analytics] Upload failed; queued for retry. Status:", ok and response.StatusCode or "network error")
 end
 flushing = false
end
local function joined(player)
 if sessions[player] then return end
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
 while not closing do
  task.wait(30)
  if closing then break end
  for player in sessions do emit(player, "heartbeat") end
  flush()
 end
end)
game:BindToClose(function()
 closing = true
 for player in sessions do emit(player, "leave") end
 local deadline = os.clock() + 25
 while (#queue > 0 or flushing) and os.clock() < deadline do
  flush()
  task.wait(0.2)
 end
end)
