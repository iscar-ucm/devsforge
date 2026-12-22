//! User code of the Output Handler `y_out`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use crate::AsyncDtDataSourceSimulationOutput;
use crate::types::DataSource;
use embassy_time::Instant;

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// Simulation start: time origin of the telemetry.
    pub start: Instant,
    /// `Y` outputs received; one in every 10 is emitted (~10 Hz).
    pub count: u32,
    /// Origin of the last emitted line: a change is always emitted.
    pub last_src: DataSource,
}

/// Runs inside the coordinator after each output function: it must be fast.
/// Emits over RTT the Y output (fused yaw) together with the PT reading and the fusion state.
pub fn propagate(res: &mut Resources, output: &AsyncDtDataSourceSimulationOutput) {
    let (Some(q), Some(w), Some(status)) = (
        output.o_q_y.get_values().first(),
        output.o_w_y.get_values().first(),
        output.o_status.get_values().first(),
    ) else {
        return;
    };
    res.count += 1;
    if res.count % 10 != 0 && status.src == res.last_src {
        return;
    }
    res.last_src = status.src;
    rtt_target::rprintln!(
        "[y_out] t={:.2} src={:?} yaw_y={:.2} yaw_pt={:.2} res={:.2} w_y={:.3} gated={} age={:.2} T_pt={:.0}ms",
        res.start.elapsed().as_millis() as f64 / 1000.0,
        status.src,
        q.yaw_deg(),
        status.yaw_pt_deg,
        status.residual_deg,
        w.0.z,
        status.n_gated,
        status.pt_age_s,
        status.period_s * 1000.0
    );
}
