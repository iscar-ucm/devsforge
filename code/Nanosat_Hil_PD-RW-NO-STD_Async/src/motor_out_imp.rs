//! User code of the Output Handler `motor_out`: DEVSForge does not overwrite this file.

use crate::types::Vec3;
use esp_hal::gpio::Output;
use esp_hal::mcpwm::operator::PwmPin;
use esp_hal::peripherals::MCPWM0;

/// Resources the handler takes ownership of (initialized in `main`).
pub struct Resources {
    /// MCPWM0, operator 0, pin A (GPIO20, 20 kHz, duty 0..100).
    pub pwm_pin: PwmPin<'static, MCPWM0<'static>, 0, true>,
    /// BL4825O direction (GPIO21); kept so the pin stays high.
    pub _direction: Output<'static>,
    /// Accumulated duty cycle per axis [0, 100]; the z axis is applied.
    pub pwm: Vec3,
}

/// Usable duty range, measured with `test_motor_range` at 11.1 V (inverted logic: lower duty, faster).
/// Above ~83 % the wheel stops and only restarts below ~29 %: stay within this range.
pub const PWM_MIN: f64 = 10.0;
pub const PWM_MAX: f64 = 75.0;

/// Runs inside the coordinator: must be fast (it only writes a register).
pub fn on_o_torque(res: &mut Resources, torque: Vec3) {
    res.pwm = Vec3(res.pwm.0 + torque.0).clamp(PWM_MIN, PWM_MAX);
    res.pwm_pin.set_timestamp(res.pwm.0.z as u16);
    rtt_target::rprintln!("[motor_out] torque={:?} duty={}", torque.0, res.pwm.0.z);
}
