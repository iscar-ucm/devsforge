use xdevs::simulation::Simulator;
use std::time::{Duration, Instant};

/// Root coordinator with real-time pacing for ESP32.
/// Uses std::thread::sleep() instead of tokio for ESP-IDF compatibility.
pub struct SimpleRtCoordinator<T> {
    model: T,
    time_scale: f64,
}

impl<T: Simulator> SimpleRtCoordinator<T> {
    /// Creates a new RT coordinator.
    /// - `time_scale`: time scale factor (1.0 = real time).
    pub fn new(model: T, time_scale: f64) -> Self {
        Self { model, time_scale }
    }

    /// Runs the simulation in real time until `t_stop`.
    /// For infinite execution, pass `f64::INFINITY`.
    pub fn simulate(&mut self, t_stop: f64) {
        log::info!("Starting RT simulation (t_stop={t_stop}, time_scale={})", self.time_scale);

        let mut t_last = 0.0_f64;
        let mut t_next = self.model.start(0.);

        let rt_start = Instant::now();

        while t_next < t_stop {
            // Compute real-time duration until the next event
            let vt_duration = t_next - t_last;
            if vt_duration > 0.0 && vt_duration.is_finite() {
                // Compute how much real time has elapsed vs. how much should have
                let expected_rt = Duration::from_secs_f64(t_next * self.time_scale);
                let elapsed = rt_start.elapsed();

                if expected_rt > elapsed {
                    let sleep_time = expected_rt - elapsed;
                    std::thread::sleep(sleep_time);
                } else {
                    // Already behind schedule, do not sleep
                    let jitter = elapsed - expected_rt;
                    if jitter > Duration::from_millis(100) {
                        log::warn!("High jitter: {:?} at vt={t_next}", jitter);
                    }
                }
            }

            // Run simulation step
            self.model.collection(t_next);
            t_last = t_next;
            t_next = self.model.transition(t_last);

            log::debug!("Simulation step: vt={t_last}, next_vt={t_next}");
        }

        self.model.stop(t_last);
        log::info!("Simulation finished at vt={t_last}");
    }
}
