-- dart_boost.lua : opens the boost ball valve only when it is safe
local VALVE_FN    = 94           -- SERVO5_FUNCTION = 94 (Script Out 1)
local CLOSED_PWM  = 1000         -- find both values on the bench
local OPEN_PWM    = 2000
local MAX_OPEN_MS = 4000         -- tank is empty after about 3.5 s
local MIN_ALT_M   = 20
local MIN_SPEED   = 25           -- m/s over the ground
local MAX_PITCH   = math.rad(30)
local PLANE_MODES = {[5]=true, [6]=true, [7]=true}  -- FBWA, FBWB, CRUISE

local arm_sw  = rc:find_channel_for_option(300)  -- safe/arm switch
local fire_sw = rc:find_channel_for_option(301)  -- fire button

local open_since = nil
local used = false
local fire_was_down = false

local function close_valve(reason)
  SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  if open_since then gcs:send_text(4, "Boost closed: " .. reason) end
  open_since = nil
end

local function safe_to_fire()
  if not arming:is_armed() then return false, "disarmed" end
  if not rc:has_valid_input() then return false, "no radio" end
  if arm_sw:get_aux_switch_pos() ~= 2 then return false, "safe switch" end
  if not PLANE_MODES[vehicle:get_mode()] then return false, "not plane mode" end
  if math.abs(ahrs:get_pitch()) > MAX_PITCH then return false, "pitch" end
  local down = ahrs:get_relative_position_D_home()
  if (not down) or (-down < MIN_ALT_M) then return false, "too low" end
  if ahrs:groundspeed_vector():length() < MIN_SPEED then return false, "too slow" end
  return true, ""
end

function update()
  if not arm_sw or not fire_sw then
    SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
    gcs:send_text(0, "Boost: set RC7_OPTION=300 and RC8_OPTION=301")
    return update, 5000
  end

  local ok, why = safe_to_fire()
  local fire_down = fire_sw:get_aux_switch_pos() == 2
  local now = millis():toint()

  if open_since then
    if not ok then close_valve(why)
    elseif now - open_since > MAX_OPEN_MS then close_valve("time limit")
    elseif not fire_down then close_valve("button released") end
  elseif fire_down and not fire_was_down then
    if used then
      gcs:send_text(4, "Boost: already used, land and refill")
    elseif ok then
      open_since = now
      used = true
      SRV_Channels:set_output_pwm(VALVE_FN, OPEN_PWM)
      gcs:send_text(6, "Boost FIRE")
    else
      gcs:send_text(4, "Boost blocked: " .. why)
    end
  else
    SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
  end

  if not arming:is_armed() then used = false end
  fire_was_down = fire_down
  return update, 20
end

SRV_Channels:set_output_pwm(VALVE_FN, CLOSED_PWM)
gcs:send_text(6, "Dart boost script loaded")
return update, 1000
