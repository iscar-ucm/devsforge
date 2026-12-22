//! User code of the Input Handler `cmd_in`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use super::CmdInMsg;
use crate::hardware::{COMMANDS, Command};
use crate::types::{Quaternion, Vec3};

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// The platform's BNO055 reports its orientation rotated 180° about a horizontal axis.
    /// With `q_error = q * conj(q_target)` that adds the target instead of subtracting it, so
    /// the target is conjugated. Only with `Hardware` feedback: the twin is not rotated.
    pub sensor_flipped: bool,
}

/// Waits for the next MQTT command (already validated by `hardware.rs`) and returns it as a batch.
/// Cancellation-safe: `Channel::receive` does not lose messages if cancelled.
pub async fn wait_event(res: &mut Resources) -> CmdInMsg {
    match COMMANDS.receive().await {
        Command::Target(q) => {
            rtt_target::rprintln!("[cmd_in] i_q_target yaw={:.2}", q.yaw_deg());
            let q = if res.sensor_flipped { Quaternion(q.0.conjugate()) } else { q };
            CmdInMsg { i_q_target: Some(q), ..Default::default() }
        }
        Command::Gains(kp, kd) => {
            rtt_target::rprintln!("[cmd_in] i_kp={} i_kd={}", kp, kd);
            CmdInMsg { i_kp: Some(kp), i_kd: Some(kd), ..Default::default() }
        }
        Command::Pwm(pwm) => {
            rtt_target::rprintln!("[cmd_in] i_pwm={}", pwm);
            CmdInMsg { i_pwm: Some(Vec3::splat(pwm)), ..Default::default() }
        }
    }
}
