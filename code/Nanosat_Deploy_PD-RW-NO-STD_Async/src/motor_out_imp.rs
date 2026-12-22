//! User code of the Output Handler `motor_out`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use crate::hardware::{self, Telemetry};
use crate::types::Vec3;
use embassy_time::{Duration, Instant};
use esp_hal::gpio::Output;
use esp_hal::mcpwm::operator::PwmPin;
use esp_hal::peripherals::MCPWM0;

/// Safe BL4825O duty range measured on the HIL setup (inverted logic: above ~83 % it stops).
pub const PWM_MIN: f64 = 10.0;
pub const PWM_MAX: f64 = 75.0;

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// MCPWM0, operator 0, pin A (GPIO20, 20 kHz, duty 0..100).
    pub pwm_pin: PwmPin<'static, MCPWM0<'static>, 0, true>,
    /// BL4825O direction (GPIO21); kept so the pin stays high.
    pub _direction: Output<'static>,
    /// Duty publication period over MQTT.
    pub period: Duration,
    /// Next instant at which to publish.
    pub next: Instant,
}

/// Runs inside the coordinator for each `o_pwm` value: it must be fast.
/// The DPC already saturates the duty; it is clamped again here in case its configuration changes.
pub fn on_o_pwm(res: &mut Resources, value: Vec3) {
    // A NaN would pass the clamp and `as u16` would turn it into 0 % (maximum speed): force the slow duty
    let duty = if value.0.z.is_finite() { value.0.z.clamp(PWM_MIN, PWM_MAX) } else { PWM_MAX };
    res.pwm_pin.set_timestamp(duty as u16);
    let now = Instant::now();
    if now >= res.next {
        res.next = now + res.period;
        hardware::publish(Telemetry::Pwm(hardware::now_s(), duty));
        rtt_target::rprintln!("[motor_out] duty={:.2}", duty);
    }
}
