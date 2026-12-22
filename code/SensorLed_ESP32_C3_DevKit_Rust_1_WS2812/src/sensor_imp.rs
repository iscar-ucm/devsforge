use crate::sensor::Sensor;
use crate::hardware;

/// Internal transition: reads a new temperature from the hardware and schedules the next reading.
pub fn delta_int(sensor: &mut Sensor) {
    // Read temperature from the physical sensor
    match hardware::read_temperature() {
        Ok(temp) => {
            sensor.temperature = temp;
            log::debug!("Sensor δ_int: new reading={:.2} °C", temp);
        }
        Err(e) => {
            log::error!("Error reading temperature: {}", e);
            // Keep last valid reading
        }
    }
    // Schedule next reading after the period
    sensor.sigma = sensor.period;
}

pub fn delta_ext(sensor: &mut Sensor, e: f64) {
    sensor.sigma -= e;
}

/// Output function: emits the current temperature on the output port.
pub fn lambda(sensor: &Sensor) {
    // Safety: adding message on atomic model's output port at lambda
    unsafe { sensor.o_tmp.add_value(sensor.temperature) };
    log::info!("Sensor λ: temperature={:.2} °C", sensor.temperature);
}
