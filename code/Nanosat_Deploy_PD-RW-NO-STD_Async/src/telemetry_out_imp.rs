//! User code of the Output Handler `telemetry_out`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use crate::AsyncPdRwDtSimulationOutput;
use crate::hardware::{self, Telemetry};
use embassy_time::{Duration, Instant};

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// Publication period: the controller runs at 100 Hz, MQTT does not need that much.
    pub period: Duration,
    /// Next instant at which to publish.
    pub next: Instant,
}

/// Runs inside the coordinator after each output function: it must be fast.
/// Queues the attitude error and torque for MQTT (non-blocking) and summarises them over RTT.
pub fn propagate(res: &mut Resources, output: &AsyncPdRwDtSimulationOutput) {
    let q_error = output.o_q_error.get_values().first();
    let torque = output.o_torque.get_values().first();
    if let (Some(q_error), Some(torque)) = (q_error, torque) {
        let now = Instant::now();
        if now < res.next {
            return;
        }
        res.next = now + res.period;
        let t = hardware::now_s();
        hardware::publish(Telemetry::QError(t, *q_error));
        hardware::publish(Telemetry::Torque(t, *torque));
        rtt_target::rprintln!("[telemetry_out] t={:.3} yaw_err={:.2} tz={:.3}", t, q_error.yaw_deg(), torque.0.z);
    }
}
