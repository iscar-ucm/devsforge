//! User code of the Input Handler `pt_in`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use super::{PtInMsg, PtInSender};
use crate::types::{Quaternion, Vec3};
use bno055::Bno055;
use core::sync::atomic::{AtomicU32, Ordering};
use embassy_time::{Duration, Timer};
use esp_hal::Async;
use esp_hal::i2c::master::I2c;
use nalgebra::Vector3;

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// PT: BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode.
    pub imu: Bno055<I2c<'static, Async>>,
    /// Sampling period [ms]; the CCU changes it via `X_PT^µ` (`pt_cfg_out`).
    pub period_ms: &'static AtomicU32,
    /// `true` while the sensor is not responding, so it is reported only when it starts and when it recovers.
    pub failing: bool,
    /// Readings discarded after switching to NDOF: the first ones are not the real attitude.
    pub settle_samples: u32,
}

/// Reads one BNO055 sample and sends it as a single batch (`q` and `w` together).
/// If the sensor does not respond it sends nothing: the CCU carries on with the twin.
pub async fn produce(res: &mut Resources, tx: &PtInSender) {
    match (res.imu.quaternion(), res.imu.gyro_data()) {
        // Right after switching to NDOF the BNO055 returns a null quaternion: it is discarded
        (Ok(q), Ok(_)) if !(0.8..1.2).contains(&(q.s * q.s + q.v.x * q.v.x + q.v.y * q.v.y + q.v.z * q.v.z)) => {}
        (Ok(_), Ok(_)) if res.settle_samples > 0 => res.settle_samples -= 1,
        (Ok(q), Ok(w)) => {
            if res.failing {
                res.failing = false;
                rtt_target::rprintln!("[pt_in] BNO055 recovered");
            }
            let msg = PtInMsg {
                i_q_pt: Some(Quaternion(nalgebra::Quaternion::new(
                    q.s as f64, q.v.x as f64, q.v.y as f64, q.v.z as f64,
                ))),
                // The BNO055 reports the gyroscope in deg/s; the model works in rad/s
                i_w_pt: Some(Vec3(Vector3::new(
                    (w.x as f64).to_radians(),
                    (w.y as f64).to_radians(),
                    (w.z as f64).to_radians(),
                ))),
            };
            tx.send(msg).await;
        }
        _ => {
            if !res.failing {
                res.failing = true;
                rtt_target::rprintln!("[pt_in] BNO055 not responding: Y continues with the twin only");
            }
        }
    }
    Timer::after(Duration::from_millis(u64::from(res.period_ms.load(Ordering::Relaxed)))).await;
}
