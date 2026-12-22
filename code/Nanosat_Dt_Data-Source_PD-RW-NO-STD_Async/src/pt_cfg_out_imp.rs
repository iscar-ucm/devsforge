//! User code of the Output Handler `pt_cfg_out`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use core::sync::atomic::{AtomicU32, Ordering};

/// Safe BNO055 sampling period range in NDOF [ms].
pub const PERIOD_MIN_MS: f64 = 10.0;
pub const PERIOD_MAX_MS: f64 = 2000.0;

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// Sampling period [ms] read by the `pt_in` task.
    pub period_ms: &'static AtomicU32,
}

/// Runs inside the coordinator for each `o_x_pt` value (`X_PT^µ`: sampling period [s]).
pub fn on_o_x_pt(res: &mut Resources, value: f64) {
    // A NaN would pass the clamp and `as u32` would turn it into 0 ms: it is ignored
    if !value.is_finite() {
        return;
    }
    let ms = (value * 1000.0).clamp(PERIOD_MIN_MS, PERIOD_MAX_MS) as u32;
    res.period_ms.store(ms, Ordering::Relaxed);
    rtt_target::rprintln!("[pt_cfg_out] PT sampling period = {} ms", ms);
}
