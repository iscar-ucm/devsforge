//! User code of the Output Handler `telemetry_out`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use crate::AsyncPdRwDtSimulationOutput;
use embassy_time::Instant;

/// Resources owned by the handler (initialized in `main`).
pub struct Resources {
    /// Simulation start: time origin of the telemetry.
    pub start: Instant,
}

/// Runs inside the coordinator after each output function: it must be fast.
/// Emits one RTT line per control action: time, yaw error and z torque.
pub fn propagate(res: &mut Resources, output: &AsyncPdRwDtSimulationOutput) {
    let q_error = output.o_q_error.get_values().first();
    let torque = output.o_torque.get_values().first();
    if let (Some(q_error), Some(torque)) = (q_error, torque) {
        rtt_target::rprintln!(
            "[telemetry_out] t={:.3} yaw_err={:.2} tz={:.3}",
            res.start.elapsed().as_millis() as f64 / 1000.0,
            q_error.yaw_deg(),
            torque.0.z
        );
    }
}
