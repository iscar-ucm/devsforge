//! User code of the Input Handler `imu_in`: DEVSForge only overwrites it if confirmed.

#![allow(unused_variables)]

use super::{ImuInMsg, ImuInSender};
use crate::types::{Quaternion, Vec3};
use bno055::Bno055;
use embassy_time::{Duration, Timer};
use esp_hal::Async;
use esp_hal::i2c::master::I2c;
use nalgebra::Vector3;

/// Resources owned by the handler (initialized in `main`).
pub struct Resources {
    /// BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode.
    pub imu: Bno055<I2c<'static, Async>>,
    /// Sampling period.
    pub period: Duration,
}

/// Reads a BNO055 sample and sends it as a single batch (`q` and `w` together).
pub async fn produce(res: &mut Resources, tx: &ImuInSender) {
    match (res.imu.quaternion(), res.imu.gyro_data()) {
        // Right after switching to NDOF the BNO055 delivers a null quaternion: it is discarded
        (Ok(q), Ok(_)) if !(0.8..1.2).contains(&(q.s * q.s + q.v.x * q.v.x + q.v.y * q.v.y + q.v.z * q.v.z)) => {}
        (Ok(q), Ok(w)) => {
            let msg = ImuInMsg {
                i_q: Some(Quaternion(nalgebra::Quaternion::new(
                    q.s as f64, q.v.x as f64, q.v.y as f64, q.v.z as f64,
                ))),
                // The BNO055 delivers the gyroscope in degrees/s; the model works in rad/s
                i_w: Some(Vec3(Vector3::new(
                    (w.x as f64).to_radians(),
                    (w.y as f64).to_radians(),
                    (w.z as f64).to_radians(),
                ))),
            };
            tx.send(msg).await;
        }
        _ => {
            rtt_target::rprintln!("[imu_in] BNO055 read error");
        }
    }
    Timer::after(res.period).await;
}
