use esp_hal::rmt::{Channel, Tx};
use esp_hal::Blocking;

#[path = "led_imp.rs"]
mod led_imp;

pub struct LedState {
    pub channel: Option<Channel<'static, Blocking, Tx>>,
    pub sigma: f64,
}

xdevs::component!(
    ident = Led,
    input = {
        i_tmp<f32, 4>,
    },
    state = LedState,
);

impl xdevs::Atomic for Led {
    fn delta_int(state: &mut Self::State) {
        led_imp::delta_int(state);
    }

    fn delta_ext(state: &mut Self::State, e: f64, x: &Self::Input) {
        led_imp::delta_ext(state, x, e);
    }

    fn lambda(state: &Self::State, output: &mut Self::Output) {
        led_imp::lambda(state, output);
    }

    fn ta(state: &Self::State) -> f64 {
        state.sigma
    }
}
