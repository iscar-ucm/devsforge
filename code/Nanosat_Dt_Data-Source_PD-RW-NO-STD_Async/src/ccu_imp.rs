#![allow(unused_variables)]
use super::{CcuInput, CcuOutput, CcuState};
use crate::types::{DataSource, DtUpdate, Quaternion, Status, Vec3};

/// Requests a sampling period from the PT; `X_PT` is emitted only if it changes.
fn request_period(state: &mut CcuState, period_s: f64) {
    if state.period_s != period_s {
        state.period_s = period_s;
        state.out_x_pt = Some(period_s);
    }
}

/// If the PT is silent for more than `hold_s`, `Y` becomes the twin alone and fast sampling is requested.
fn check_holdover(state: &mut CcuState) {
    if let Some(t_pt) = state.t_pt
        && state.src != DataSource::DtOnly
        && state.t - t_pt > state.cfg.hold_s
    {
        state.src = DataSource::DtOnly;
        state.locked = false;
        state.calm = 0;
        let fast = state.cfg.period_fast_s;
        request_period(state, fast);

        // Rate within the gyroscope noise: the twin stays still instead of drifting
        if let Some(w_dt) = state.w_dt
            && w_dt.0.norm().to_degrees() < state.cfg.calm_w_dps
        {
            state.w_dt = Some(Vec3(w_dt.0 * 0.0));
            state.out_x_dt = Some(DtUpdate {
                dtheta: Vec3(w_dt.0 * 0.0),
                dw: Vec3(-w_dt.0),
            });
        }
    }
}

/// Compares a PT reading with the twin prediction and decides the correction.
fn fuse(state: &mut CcuState, q_pt: Quaternion, w_pt: Vec3) {
    let (Some(q_dt), Some(w_dt)) = (state.q_dt, state.w_dt) else {
        return;
    };
    let cfg = state.cfg;

    // exp(theta) = q_pt * q_dt^-1: rotation that would take the prediction to the reading
    let theta = Quaternion::error(q_pt, q_dt).rotation_vector();
    let residual_deg = theta.0.norm().to_degrees();
    state.residual_deg = residual_deg;
    state.yaw_pt_deg = q_pt.yaw_deg();
    state.t_pt = Some(state.t);
    state.out_y = true;

    if state.locked && residual_deg > cfg.gate_deg {
        // Outlier reading: no correction; if it repeats, the twin locks on again
        state.src = DataSource::Gated;
        state.n_gated += 1;
        state.n_rejected += 1;
        if state.n_rejected >= cfg.resync_n {
            state.locked = false;
            state.n_rejected = 0;
        }
    } else {
        state.n_rejected = 0;
        if residual_deg < cfg.lock_deg {
            state.locked = true;
        }
        state.src = if state.locked { DataSource::Fused } else { DataSource::Acquiring };

        let update = DtUpdate {
            dtheta: Vec3(theta.0 * cfg.alpha),
            dw: Vec3((w_pt.0 - w_dt.0) * cfg.k_w),
        };
        let correction = Quaternion::from_rotation_vector(update.dtheta);
        state.q_dt = Some(Quaternion(correction.0 * q_dt.0).normalize());
        state.w_dt = Some(Vec3(w_dt.0 + update.dw.0));
        state.out_x_dt = Some(update);
    }

    // Adaptive sampling: slow only with a still sensor and an accurate twin; fast if it fails, moves or loses lock
    let still = w_pt.0.norm().to_degrees() < cfg.calm_w_dps;
    if state.src == DataSource::Fused && still && residual_deg < cfg.calm_deg {
        state.calm += 1;
    } else {
        state.calm = 0;
    }
    if state.calm >= cfg.calm_n {
        request_period(state, cfg.period_slow_s);
    } else if state.src != DataSource::Fused || !still || residual_deg > cfg.busy_deg {
        request_period(state, cfg.period_fast_s);
    }
}

/// Internal transition: after emitting, go back to the waiting state.
pub fn delta_int(state: &mut CcuState) {
    state.out_y = false;
    state.out_x_dt = None;
    state.out_x_pt = None;
    state.sigma = f64::INFINITY;
}

/// External transition: stores `Y_DT` and processes each `Y_PT` reading.
pub fn delta_ext(state: &mut CcuState, input: &CcuInput, e: f64) {
    state.t += e;

    if let Some(&q) = input.i_q_dt.get_values().first() {
        state.q_dt = Some(q);
        state.out_y = true;
        check_holdover(state);
    }
    if let Some(&w) = input.i_w_dt.get_values().first() {
        state.w_dt = Some(w);
    }
    if let (Some(&q_pt), Some(&w_pt)) = (input.i_q_pt.get_values().first(), input.i_w_pt.get_values().first()) {
        fuse(state, q_pt, w_pt);
    }

    state.sigma = if state.out_y || state.out_x_dt.is_some() || state.out_x_pt.is_some() {
        0.0
    } else {
        f64::INFINITY
    };
}

/// Output function: Y (attitude, angular velocity and status), plus pending X_DT and X_PT.
pub fn lambda(state: &CcuState, output: &mut CcuOutput) {
    if state.out_y
        && let (Some(q), Some(w)) = (state.q_dt, state.w_dt)
    {
        output.o_q.add_value(q).unwrap();
        output.o_w.add_value(w).unwrap();
        output
            .o_status
            .add_value(Status {
                src: state.src,
                residual_deg: state.residual_deg,
                yaw_pt_deg: state.yaw_pt_deg,
                n_gated: state.n_gated,
                pt_age_s: state.t_pt.map_or(f64::INFINITY, |t_pt| state.t - t_pt),
                period_s: state.period_s,
            })
            .unwrap();
    }
    if let Some(x) = state.out_x_dt {
        output.o_x_dt.add_value(x).unwrap();
    }
    if let Some(period_s) = state.out_x_pt {
        output.o_x_pt.add_value(period_s).unwrap();
    }
}
