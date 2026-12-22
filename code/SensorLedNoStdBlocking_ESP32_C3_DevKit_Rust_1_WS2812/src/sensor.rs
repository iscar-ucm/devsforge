use esp_hal::Blocking;
use shtcx::ShtC3;

#[path = "sensor_imp.rs"]
mod sensor_imp;

pub struct SensorState {
    pub temperature_prev: f32,
    pub sensor: ShtC3<esp_hal::i2c::master::I2c<'static, Blocking>>,
    pub delay: esp_hal::delay::Delay,
    pub period: f64,
    pub sigma: f64,
}

xdevs::component!(
    ident = Sensor,
    output = {
        o_tmp<f32, 4>,
    },
    state = SensorState,
);

impl xdevs::Atomic for Sensor {
    fn delta_int(state: &mut Self::State) {
        sensor_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        sensor_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        sensor_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
