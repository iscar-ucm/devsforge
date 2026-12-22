use crate::led::Led;
use crate::hardware::{self, LedColor};

/// Internal transition: returns to the passive state.
pub fn delta_int(led: &mut Led) {
	led.sigma = f64::INFINITY;
}

/// External transition: receives temperature, determines color and drives the physical LED.
pub fn delta_ext(led: &mut Led, e: f64) {
    led.sigma -= e;

    // Read the last temperature received on the input port
    let temps = unsafe { led.i_tmp.get_values() };
    if let Some(&temp) = temps.last() {
        // Determine color from thresholds
        let new_color = if temp < led.threshold_warm {
            LedColor::Blue
        } else if temp < led.threshold_hot {
            LedColor::Green
        } else {
            LedColor::Red
        };

        // Only update the LED if the color changed
        if new_color != led.current_color {
            led.current_color = new_color;
            match hardware::set_led_color(new_color) {
                Ok(()) => {
                    log::info!(
                        "LED δ_ext: color={:?} (temp={:.2} °C, thresholds: <{:.1}=Blue, <{:.1}=Green, >=Red)",
                        new_color, temp, led.threshold_warm, led.threshold_hot
                    );
                }
                Err(e) => {
                    log::error!("Error controlling LED: {}", e);
                }
            }
        } else {
            log::debug!("LED δ_ext: no color change (temp={:.2} °C)", temp);
        }
    }

    // The LED stays passive (no internal transition scheduled)
    led.sigma = f64::INFINITY;
}

/// Output function: produces no output (sink model).
pub fn lambda(led: &Led) {
    // The LED is a sink model: it has no output ports.
    // This function should never run since sigma = INFINITY.
}
