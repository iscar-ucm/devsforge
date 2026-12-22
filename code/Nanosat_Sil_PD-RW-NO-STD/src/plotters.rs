use ::plotters::coord::{types::RangedCoordf64, Shift};
use ::plotters::prelude::*;

use crate::transducer::SharedHistory;
use crate::types::{Quaternion, Vec3};

/// Output directory and path of the generated image.
const OUT_DIR: &str = "images";
const OUT_FILE_NAME: &str = "images/Simulation Result.png";

/// Generates the ADCS simulation plots: attitude error, satellite angular
/// velocity and reaction wheel speeds.
pub fn draw(shared_history: SharedHistory, total_time: f64) {
    std::fs::create_dir_all(OUT_DIR).expect("Unable to create the output directory");

    let transducer = shared_history.borrow();
    let root = BitMapBackend::new(OUT_FILE_NAME, (1600, 1200)).into_drawing_area();
    root.fill(&WHITE).unwrap();

    let areas = root.split_evenly((3, 1));
    let ten_percent = total_time * 0.1;
    let max_x = total_time + ten_percent;
    let dt = total_time / transducer.get_q_error_history().len() as f64;

    let q_error_range = transducer.get_q_error_range_with_margin();
    let w_history_range = transducer.get_w_history_range_with_margin();
    let rw_speeds_range = transducer.get_rw_speeds_range_with_margin();

    draw_q_error(
        &areas[0],
        transducer.get_q_error_history(),
        ten_percent,
        max_x,
        q_error_range.0,
        q_error_range.1,
        dt,
    );
    draw_w_history(
        &areas[1],
        transducer.get_w_history(),
        ten_percent,
        max_x,
        w_history_range.0,
        w_history_range.1,
        dt,
    );
    draw_rw_speeds_history(
        &areas[2],
        transducer.get_rw_speeds_history(),
        ten_percent,
        max_x,
        rw_speeds_range.0,
        rw_speeds_range.1,
        dt,
    );

    root.present()
        .expect("Unable to write the simulation result to file");
    println!(
        "Nanosatellite Attitude Control Simulation has been saved to {}",
        OUT_FILE_NAME
    );
}

/// Attitude error plot: (x,y,z) components of the error quaternion.
fn draw_q_error(
    area: &DrawingArea<BitMapBackend, Shift>,
    data: &[Quaternion],
    min_x: f64,
    max_x: f64,
    min_y: f64,
    max_y: f64,
    dt: f64,
) {
    let mut ctx = ChartBuilder::on(area)
        .set_label_area_size(LabelAreaPosition::Left, 60)
        .set_label_area_size(LabelAreaPosition::Bottom, 40)
        .margin(30)
        .caption(
            "Nanosatellite Attitude Control Simulation",
            ("sans-serif", 40),
        )
        .build_cartesian_2d(-min_x..max_x, min_y..max_y)
        .unwrap();

    configure_mesh(&mut ctx, "", "Attitude Error");

    let series_data: [(&RGBColor, &str, fn(&Quaternion) -> f64); 3] = [
        (&BLUE, "Error q_x", |q| q.0.i),
        (&RED, "Error q_y", |q| q.0.j),
        (&GREEN, "Error q_z", |q| q.0.k),
    ];

    for (color, label, extractor) in series_data {
        ctx.draw_series(LineSeries::new(
            data.iter()
                .enumerate()
                .map(|(i, q)| (i as f64 * dt, extractor(q))),
            ShapeStyle::from(color).stroke_width(2),
        ))
        .unwrap()
        .label(label)
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], *color));
    }

    draw_series_labels(&mut ctx);
}

/// Satellite angular velocity plot.
fn draw_w_history(
    area: &DrawingArea<BitMapBackend, Shift>,
    data: &[Vec3],
    min_x: f64,
    max_x: f64,
    min_y: f64,
    max_y: f64,
    dt: f64,
) {
    let mut ctx = ChartBuilder::on(area)
        .margin(30)
        .set_label_area_size(LabelAreaPosition::Left, 60)
        .set_label_area_size(LabelAreaPosition::Bottom, 40)
        .build_cartesian_2d(-min_x..max_x, min_y..max_y)
        .unwrap();

    configure_mesh(&mut ctx, "", "Angular Velocity [rad/s]");

    let series_data: [(&RGBColor, &str, fn(&Vec3) -> f64); 3] = [
        (&BLUE, "w_x", |v| v.0.x),
        (&RED, "w_y", |v| v.0.y),
        (&GREEN, "w_z", |v| v.0.z),
    ];

    for (color, label, extractor) in series_data {
        ctx.draw_series(LineSeries::new(
            data.iter()
                .enumerate()
                .map(|(i, v)| (i as f64 * dt, extractor(v))),
            ShapeStyle::from(color).stroke_width(2),
        ))
        .unwrap()
        .label(label)
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], *color));
    }

    draw_series_labels(&mut ctx);
}

/// Reaction wheel speeds plot.
fn draw_rw_speeds_history(
    area: &DrawingArea<BitMapBackend, Shift>,
    data: &[Vec3],
    min_x: f64,
    max_x: f64,
    min_y: f64,
    max_y: f64,
    dt: f64,
) {
    let mut ctx = ChartBuilder::on(area)
        .margin(30)
        .set_label_area_size(LabelAreaPosition::Left, 60)
        .set_label_area_size(LabelAreaPosition::Bottom, 40)
        .build_cartesian_2d(-min_x..max_x, min_y..max_y)
        .unwrap();

    configure_mesh(&mut ctx, "Time [s]", "Reaction Wheel Speed [rad/s]");

    let series_data: [(&RGBColor, &str, fn(&Vec3) -> f64); 3] = [
        (&BLUE, "RW 1", |v| v.0.x),
        (&RED, "RW 2", |v| v.0.y),
        (&GREEN, "RW 3", |v| v.0.z),
    ];

    for (color, label, extractor) in series_data {
        ctx.draw_series(LineSeries::new(
            data.iter()
                .enumerate()
                .map(|(i, v)| (i as f64 * dt, extractor(v))),
            ShapeStyle::from(color).stroke_width(2),
        ))
        .unwrap()
        .label(label)
        .legend(|(x, y)| PathElement::new(vec![(x, y), (x + 20, y)], *color));
    }

    draw_series_labels(&mut ctx);
}

/// Adds the series legend to the chart.
fn draw_series_labels<'a>(
    ctx: &mut ChartContext<'a, BitMapBackend<'a>, Cartesian2d<RangedCoordf64, RangedCoordf64>>,
) {
    ctx.configure_series_labels()
        .background_style(WHITE.mix(0.8))
        .border_style(BLACK)
        .position(SeriesLabelPosition::UpperRight)
        .draw()
        .unwrap();
}

/// Configures the chart axes and grid.
fn configure_mesh<'a>(
    ctx: &mut ChartContext<'a, BitMapBackend<'a>, Cartesian2d<RangedCoordf64, RangedCoordf64>>,
    x: &str,
    y: &str,
) {
    ctx.configure_mesh()
        .x_desc(x)
        .y_desc(y)
        .label_style(("sans-serif", 20))
        .draw()
        .unwrap();
}
