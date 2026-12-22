//! User code of the Input Handler `imu_in`: DEVSForge only overwrites it after confirmation.

#![allow(unused_variables)]

use super::{ImuInMsg, ImuInSender};
use crate::hardware::{self, COMMANDS, Command, IMU_RUNNING, Telemetry};
use crate::types::{Quaternion, Vec3};
use bno055::Bno055;
use core::sync::atomic::Ordering;
use embassy_time::{Duration, Timer};
use esp_hal::Async;
use esp_hal::i2c::master::I2c;
use nalgebra::Vector3;

/// Resources the handler takes ownership of (initialised in `main`).
pub struct Resources {
    /// BNO055 on I2C0 (SDA=GPIO18, SCL=GPIO19), NDOF mode.
    pub imu: Bno055<I2c<'static, Async>>,
    /// Sampling period.
    pub period: Duration,
    /// Samples discarded at start-up while the BNO055 fusion settles
    /// (the first one is almost the identity). Afterwards the target is set to the measured yaw
    /// so that the run starts with error ≈ 0. `0` = no wait and no target.
    pub settle_samples: u32,
}

/// Reads one BNO055 sample and sends it as a single batch (`q` and `w` together).
/// `/nanosat/Stop` pauses the reading: the model keeps the last sample received.
pub async fn produce(res: &mut Resources, tx: &ImuInSender) {
    if !IMU_RUNNING.load(Ordering::Relaxed) {
        Timer::after(res.period).await;
        return;
    }
    match (res.imu.quaternion(), res.imu.gyro_data()) {
        // Right after switching to NDOF the BNO055 returns a null quaternion: it is discarded
        (Ok(q), Ok(_)) if !(0.8..1.2).contains(&(q.s * q.s + q.v.x * q.v.x + q.v.y * q.v.y + q.v.z * q.v.z)) => {}
        (Ok(q), Ok(w)) => {
            let q = Quaternion(nalgebra::Quaternion::new(q.s as f64, q.v.x as f64, q.v.y as f64, q.v.z as f64));
            hardware::publish(Telemetry::Q(hardware::now_s(), q));
            if res.settle_samples > 0 {
                res.settle_samples -= 1;
                if res.settle_samples == 0 {
                    let _ = COMMANDS.try_send(Command::Target(Quaternion::from_yaw_deg(q.yaw_deg())));
                    rtt_target::rprintln!("[imu_in] Initial target = current yaw ({:.2})", q.yaw_deg());
                    hardware::set_status("Control active: initial target = measured yaw");
                }
                Timer::after(res.period).await;
                return;
            }
            let msg = ImuInMsg {
                i_q: Some(q),
                // The BNO055 reports the gyroscope in deg/s; the model works in rad/s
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
