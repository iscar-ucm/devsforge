//! User code of the Output Handler `motor_out`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use crate::types::Vec3;
use esp_hal::gpio::Output;
use esp_hal::mcpwm::operator::PwmPin;
use esp_hal::peripherals::MCPWM0;

/// Safe BL4825O duty range measured on the HIL (inverted logic: above ~83 % it stops).
pub const PWM_MIN: f64 = 10.0;
pub const PWM_MAX: f64 = 75.0;

/// Resources owned by the handler (initialized in `main`).
pub struct Resources {
    /// MCPWM0, operator 0, pin A (GPIO20, 20 kHz, duty 0..100).
    pub pwm_pin: PwmPin<'static, MCPWM0<'static>, 0, true>,
    /// BL4825O direction (GPIO21); kept to hold the pin high.
    pub _direction: Output<'static>,
}

/// Runs inside the coordinator for each `o_pwm` value: it must be fast.
/// The DPC already saturates the duty; it is clamped again here in case its configuration changes.
pub fn on_o_pwm(res: &mut Resources, value: Vec3) {
    // A NaN would pass the clamp and `as u16` would turn it into 0 % (maximum speed): the slow duty is forced
    let duty = if value.0.z.is_finite() { value.0.z.clamp(PWM_MIN, PWM_MAX) } else { PWM_MAX };
    res.pwm_pin.set_timestamp(duty as u16);
    rtt_target::rprintln!("[motor_out] duty={:.2}", duty);
}
