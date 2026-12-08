-- Deterministic mocked Roblox services; not a substitute for Studio verification.
local function scenario(name, test)
 local hClock = 0
 local hTasks = {}
 local hRequests = {}
 local hResponses = {}
 local hWarnings = {}
 local hPlayers = {}
 local hCounter = 0
 local hShutdown
 local os = {clock = function() return hClock end}
 local function warn(...)
  table.insert(hWarnings, table.concat({...}, " "))
 end
 local task = {}
 function task.spawn(fn)
  table.insert(hTasks, {thread = coroutine.create(fn), wake = hClock})
 end
 function task.wait(seconds)
  return coroutine.yield(seconds or 0)
 end
 local function advance(target)
  local steps = 0
  while true do
   table.sort(hTasks, function(a,b) return a.wake < b.wake end)
   local nextTask = hTasks[1]
   if not nextTask or nextTask.wake > target then break end
   table.remove(hTasks, 1)
   hClock = nextTask.wake
   local ok, waitFor = coroutine.resume(nextTask.thread)
   assert(ok, tostring(waitFor))
   if coroutine.status(nextTask.thread) ~= "dead" then
    table.insert(hTasks, {thread = nextTask.thread, wake = hClock + math.max(waitFor or 0, 0.01)})
   end
   steps += 1
   assert(steps < 20000, "scheduler runaway")
  end
  hClock = target
 end
 local function signal()
  return {Connect = function(self, fn) self.callback = fn end}
 end
 local added = signal()
 local removed = signal()
 local Players = {PlayerAdded = added, PlayerRemoving = removed, GetPlayers = function() return {} end}
 local HttpService = {}
 function HttpService:GenerateGUID()
  hCounter += 1
  return "id-" .. hCounter
 end
 function HttpService:JSONEncode(value) return value end
 function HttpService:JSONDecode(value)
  assert(type(value) == "table", "invalid JSON")
  return value
 end
 function HttpService:RequestAsync(request)
  table.insert(hRequests, {at=hClock, body=request.Body})
  local action = table.remove(hResponses, 1) or {}
  if action.network then error("network unavailable") end
  local status = action.status or 200
  local rejected = action.reject and {{index=0,reason="invalid"}} or {}
  return {StatusCode=status, Success=status>=200 and status<300,
   Headers=action.retry and {["Retry-After"]=tostring(action.retry)} or {},
   Body=action.badAck and "invalid" or {acknowledged=true,accepted=#request.Body.events-#rejected,rejected=rejected}}
 end
 local RunService = {IsStudio = function() return true end}
 local DateTime = {now=function() return {ToIsoDate=function() return "2026-12-08T12:00:00.000Z" end} end}
 local game = {JobId="",GameId=123,PlaceId=456, GetService=function(_,name)
  return ({HttpService=HttpService,Players=Players,RunService=RunService})[name]
 end, BindToClose=function(_,fn) hShutdown=fn end}
 -- SDK_SOURCE
 local context = {
  advance=advance, requests=hRequests, responses=hResponses, warnings=hWarnings,
  join=function(id)
   local p={UserId=id}; hPlayers[id]=p; added.callback(p); return p
  end,
  leave=function(id) removed.callback(hPlayers[id]);hPlayers[id]=nil end,
  shutdown=function() task.spawn(hShutdown) end,
 }
 test(context)
 print("PASS " .. name)
end
scenario("join heartbeat leave rejoin and shutdown", function(c)
 c.join(42);c.advance(0)
 assert(c.requests[1].body.events[1].type=="join")
 assert(c.requests[1].body.environment=="studio")
 local id=c.requests[1].body.events[1].sessionId
 c.advance(31);assert(c.requests[2].body.events[1].type=="heartbeat")
 assert(c.requests[2].body.events[1].elapsedSeconds==30)
 c.leave(42);c.advance(31);assert(c.requests[3].body.events[1].type=="leave")
 c.join(42);c.advance(31);assert(c.requests[4].body.events[1].sessionId~=id)
 c.shutdown();c.advance(57);assert(c.requests[5].body.events[1].type=="leave")
end)
scenario("network and 500 retries preserve event identifiers", function(c)
 table.insert(c.responses,{network=true});table.insert(c.responses,{status=500})
 c.join(42);c.advance(15)
 assert(#c.requests==3)
 assert(c.requests[1].body.events[1].eventId==c.requests[3].body.events[1].eventId)
end)
scenario("429 honors Retry-After", function(c)
 table.insert(c.responses,{status=429,retry=10});c.join(42);c.advance(9)
 assert(#c.requests==1);c.advance(11);assert(#c.requests==2)
end)
scenario("authentication failure stops uploads", function(c)
 table.insert(c.responses,{status=401});c.join(42);c.advance(0);c.join(43);c.advance(65)
 assert(#c.requests==1);assert(#c.warnings==1)
end)
scenario("partial rejection and permanent bad batches do not block future events", function(c)
 table.insert(c.responses,{reject=true});c.join(42);c.advance(1)
 table.insert(c.responses,{status=400});c.join(43);c.advance(2)
 c.advance(31);assert(#c.requests==3);assert(c.requests[3].body.events[1].type=="heartbeat")
end)
scenario("413 splits oversized batches", function(c)
 table.insert(c.responses,{status=413});c.join(42);c.join(43);c.advance(2)
 assert(#c.requests==3);assert(#c.requests[1].body.events==2)
 assert(#c.requests[2].body.events==1);assert(#c.requests[3].body.events==1)
end)
scenario("malformed acknowledgement retries instead of losing a batch", function(c)
 table.insert(c.responses,{badAck=true});c.join(42);c.advance(4)
 assert(#c.requests==2)
 assert(c.requests[1].body.events[1].eventId==c.requests[2].body.events[1].eventId)
end)
scenario("shutdown makes a bounded best-effort retry", function(c)
 for i=1,30 do table.insert(c.responses,{status=503}) end
 c.join(42);c.advance(0);c.shutdown();c.advance(26)
 local found=false
 for _,message in c.warnings do if string.find(message,"Shutdown deadline reached",1,true) then found=true end end
 assert(found,"must disclose unsent events")
end)
scenario("buffer remains bounded while offline", function(c)
 table.insert(c.responses,{status=503})
 for i=1,1050 do c.join(i) end
 c.advance(0)
 assert(#c.requests[1].body.events==100)
 local found=false
 for _,message in c.warnings do if string.find(message,"Buffer full",1,true) then found=true end end
 assert(found,"must disclose dropped events")
end)
