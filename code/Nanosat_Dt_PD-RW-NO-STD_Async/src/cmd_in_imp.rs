//! User code of the Input Handler `cmd_in`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use super::CmdInMsg;
use crate::types::{Quaternion, Vec3};
use embassy_time::{Duration, Instant, Timer};

/// Script command: instant [s] since start and optional values (`None` = unchanged).
struct Command {
    t: f64,
    yaw_target_deg: Option<f64>,
    kp: Option<f64>,
    kd: Option<f64>,
    pwm: Option<f64>,
}

/// Same script as `host/data/commands.csv`; in the deployment layer it is replaced by MQTT.
const SCRIPT: [Command; 5] = [
    Command { t: 6.5, yaw_target_deg: Some(0.0), kp: None, kd: None, pwm: None },
    Command { t: 9.0, yaw_target_deg: None, kp: Some(0.05), kd: None, pwm: None },
    Command { t: 12.0, yaw_target_deg: None, kp: None, kd: Some(-0.2), pwm: None },
    Command { t: 15.0, yaw_target_deg: None, kp: None, kd: None, pwm: Some(50.0) },
    Command { t: 17.5, yaw_target_deg: None, kp: None, kd: None, pwm: Some(200.0) },
];

/// Resources owned by the handler (initialized in `main`).
pub struct Resources {
    /// Time origin of the script: set on the first wait, when the simulation starts.
    pub start: Option<Instant>,
    /// Index of the next command.
    pub next: usize,
    /// Sends `kp`/`kd`: they are test-bench gains and make the `ImuSw` twin diverge.
    pub send_gains: bool,
}

/// Waits until the instant of the next script command and returns it as a single batch.
/// Cancellation-safe: the index only advances when the command is delivered.
pub async fn wait_event(res: &mut Resources) -> CmdInMsg {
    let start = *res.start.get_or_insert_with(Instant::now);
    let Some(cmd) = SCRIPT.get(res.next) else {
        return core::future::pending().await;
    };
    Timer::at(start + Duration::from_millis((cmd.t * 1000.0) as u64)).await;
    res.next += 1;
    let (kp, kd) = if res.send_gains { (cmd.kp, cmd.kd) } else { (None, None) };
    rtt_target::rprintln!(
        "[cmd_in] t={} yaw_target={:?} kp={:?} kd={:?} pwm={:?}",
        cmd.t, cmd.yaw_target_deg, kp, kd, cmd.pwm
    );
    CmdInMsg {
        i_q_target: cmd.yaw_target_deg.map(Quaternion::from_yaw_deg),
        i_kp: kp,
        i_kd: kd,
        i_pwm: cmd.pwm.map(Vec3::splat),
    }
}
