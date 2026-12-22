//! Deployment layer: WiFi, TCP/IP stack and MQTT client of the twin.
//!
//! The model handlers never touch the network: `cmd_in` reads `COMMANDS`, and `imu_in`, `motor_out` and
//! `telemetry_out` leave their samples in `TELEMETRY`. The tasks in this module do the rest, so
//! the control loop keeps running even if the WiFi or the broker goes down.

#![allow(dead_code)]

#[path = "secrets.rs"]
mod secrets;

use crate::types::{Quaternion, Vec3};
use core::cell::RefCell;
use core::fmt::Write;
use core::sync::atomic::{AtomicBool, Ordering};
use embassy_executor::Spawner;
use embassy_futures::select::{Either3, select3};
use embassy_net::tcp::TcpSocket;
use embassy_net::{Ipv4Address, Stack, StackResources};
use embassy_sync::blocking_mutex::Mutex;
use embassy_sync::blocking_mutex::raw::CriticalSectionRawMutex;
use embassy_sync::channel::Channel;
use embassy_sync::signal::Signal;
use embassy_time::{Duration, Instant, Timer};
use esp_hal::peripherals::WIFI;
use esp_radio::wifi::sta::StationConfig;
use esp_radio::wifi::{Config, Interface, WifiController};
use rtt_target::rprintln;
use rust_mqtt::Bytes;
use rust_mqtt::buffer::AllocBuffer;
use rust_mqtt::client::Client;
use rust_mqtt::client::event::Event;
use rust_mqtt::client::options::{ConnectOptions, PublicationOptions, SubscriptionOptions, TopicReference};
use rust_mqtt::types::{MqttString, TopicName};
use static_cell::StaticCell;

/// External command received over MQTT, already validated.
pub enum Command {
    Target(Quaternion),
    Gains(f64, f64),
    Pwm(f64),
}

/// Sample published over MQTT; `t` in seconds since boot.
pub enum Telemetry {
    Q(f64, Quaternion),
    QError(f64, Quaternion),
    Torque(f64, Vec3),
    Pwm(f64, f64),
}

pub static COMMANDS: Channel<CriticalSectionRawMutex, Command, 4> = Channel::new();
pub static TELEMETRY: Channel<CriticalSectionRawMutex, Telemetry, 16> = Channel::new();
/// `/nanosat/Stop`: `false` pauses the BNO055 reading.
pub static IMU_RUNNING: AtomicBool = AtomicBool::new(true);

static STATUS: Mutex<CriticalSectionRawMutex, RefCell<heapless::String<120>>> =
    Mutex::new(RefCell::new(heapless::String::new()));
static STATUS_CHANGED: Signal<CriticalSectionRawMutex, ()> = Signal::new();

/// Sets the board status, published on `/nanosat/Sensor` on connect and every time it changes.
pub fn set_status(msg: &str) {
    STATUS.lock(|s| {
        let mut s = s.borrow_mut();
        s.clear();
        let _ = s.push_str(msg);
    });
    STATUS_CHANGED.signal(());
    rprintln!("[status] {}", msg);
}

fn status() -> heapless::String<120> {
    STATUS.lock(|s| s.borrow().clone())
}

/// Queues a sample without blocking: if the queue is full (slow or down network) it is dropped.
pub fn publish(msg: Telemetry) {
    let _ = TELEMETRY.try_send(msg);
}

/// Seconds since the board booted.
pub fn now_s() -> f64 {
    Instant::now().as_millis() as f64 / 1000.0
}

const SUBSCRIPTIONS: [&str; 5] = ["/nanosat/Stop", "/nanosat/Target", "/nanosat/Target/Yaw", "/nanosat/PWM", "/nanosat/Kp_Kd"];

/// Starts WiFi, DHCP and MQTT in their own tasks and returns right away.
/// Requires the heap (`esp_alloc`) and `esp_rtos::start` to be already initialised.
pub fn start(spawner: Spawner, wifi: WIFI<'static>) {
    let (controller, interfaces) = esp_radio::wifi::new(wifi, Default::default())
        .expect("[wifi] Could not create the WiFi controller");

    let rng = esp_hal::rng::Rng::new();
    let seed = (rng.random() as u64) << 32 | rng.random() as u64;
    static RESOURCES: StaticCell<StackResources<3>> = StaticCell::new();
    let (stack, runner) = embassy_net::new(
        interfaces.station,
        embassy_net::Config::dhcpv4(Default::default()),
        RESOURCES.init(StackResources::new()),
        seed,
    );

    spawner.spawn(wifi_task(controller).unwrap());
    spawner.spawn(net_task(runner).unwrap());
    spawner.spawn(mqtt_task(stack).unwrap());
}

/// Keeps the WiFi connection up and reconnects if it is lost.
#[embassy_executor::task]
async fn wifi_task(mut controller: WifiController<'static>) {
    let config = Config::Station(
        StationConfig::default()
            .with_ssid(secrets::WIFI_SSID)
            .with_password(secrets::WIFI_PASSWORD.into()),
    );
    if let Err(e) = controller.set_config(&config) {
        rprintln!("[wifi] Configuration rejected: {:?}", e);
        return;
    }
    loop {
        rprintln!("[wifi] Connecting to '{}'...", secrets::WIFI_SSID);
        match controller.connect_async().await {
            Ok(_) => {
                rprintln!("[wifi] Connected");
                let _ = controller.wait_for_disconnect_async().await;
                rprintln!("[wifi] Disconnected");
            }
            Err(e) => {
                rprintln!("[wifi] Connection error: {:?}", e);
            }
        }
        Timer::after(Duration::from_secs(5)).await;
    }
}

#[embassy_executor::task]
async fn net_task(mut runner: embassy_net::Runner<'static, Interface<'static>>) {
    runner.run().await
}

/// Connects to the broker, subscribes to the commands and publishes the telemetry.
/// On any network error it closes the session and retries.
#[embassy_executor::task]
async fn mqtt_task(stack: Stack<'static>) {
    let mut rx_buffer = [0u8; 2048];
    let mut tx_buffer = [0u8; 2048];
    let broker = Ipv4Address::from(secrets::BROKER_IP);

    loop {
        stack.wait_config_up().await;
        if let Some(cfg) = stack.config_v4() {
            rprintln!("[mqtt] Board IP: {}", cfg.address);
        }

        let mut socket = TcpSocket::new(stack, &mut rx_buffer, &mut tx_buffer);
        socket.set_timeout(Some(Duration::from_secs(10)));
        // Without keep-alive the socket closes after 10 s without receiving anything from the broker
        socket.set_keep_alive(Some(Duration::from_secs(3)));
        // Without Nagle each publication leaves as soon as it enters the TCP buffer
        socket.set_nagle_enabled(false);
        rprintln!("[mqtt] Connecting to broker {}:{}...", broker, secrets::BROKER_PORT);
        if let Err(e) = socket.connect((broker, secrets::BROKER_PORT)).await {
            rprintln!("[mqtt] TCP error: {:?}", e);
            Timer::after(Duration::from_secs(3)).await;
            continue;
        }

        let mut buffer = AllocBuffer;
        let mut client = Client::<'_, _, _, 5, 4, 1, 1>::new(&mut buffer);
        let options = ConnectOptions::new().clean_start();
        let id = MqttString::from_str("nanosat-esp32c6").unwrap();
        if let Err(e) = client.connect(Transport(socket), &options, Some(id)).await {
            rprintln!("[mqtt] CONNECT error: {:?}", e);
            Timer::after(Duration::from_secs(3)).await;
            continue;
        }
        rprintln!("[mqtt] Connected to broker");

        let mut ok = true;
        for name in SUBSCRIPTIONS {
            let filter = topic(name).into();
            if let Err(e) = client.subscribe(filter, SubscriptionOptions::new()).await {
                rprintln!("[mqtt] SUBSCRIBE error {}: {:?}", name, e);
                ok = false;
                break;
            }
        }
        if ok {
            let msg = status();
            ok = client
                .publish(&PublicationOptions::new(TopicReference::Name(topic("/nanosat/Sensor"))), Bytes::from(msg.as_str()))
                .await
                .is_ok();
        }

        while ok {
            // `poll_header` is cancel-safe; the rest of the packet is read afterwards without competing with the queues
            match select3(client.poll_header(), TELEMETRY.receive(), STATUS_CHANGED.wait()).await {
                Either3::First(Ok(header)) => match client.poll_body(header).await {
                    Ok(Event::Publish(p)) => {
                        let name = p.topic.as_ref().as_str();
                        match core::str::from_utf8(p.message.as_bytes()) {
                            Ok(text) => handle_command(name, text.trim()),
                            Err(_) => {
                                rprintln!("[mqtt] {}: payload is not UTF-8", name);
                            }
                        }
                    }
                    Ok(Event::Suback(s)) => {
                        rprintln!("[mqtt] SUBACK {:?}", s.reason_code);
                    }
                    Ok(_) => {}
                    Err(e) => {
                        rprintln!("[mqtt] Receive error: {:?}", e);
                        ok = false;
                    }
                },
                Either3::First(Err(e)) => {
                    rprintln!("[mqtt] Receive error: {:?}", e);
                    ok = false;
                }
                Either3::Second(sample) => {
                    let mut text: heapless::String<160> = heapless::String::new();
                    let name = format_telemetry(&sample, &mut text);
                    let options = PublicationOptions::new(TopicReference::Name(topic(name)));
                    if let Err(e) = client.publish(&options, Bytes::from(text.as_str())).await {
                        rprintln!("[mqtt] PUBLISH error {}: {:?}", name, e);
                        ok = false;
                    }
                }
                Either3::Third(()) => {
                    let msg = status();
                    let options = PublicationOptions::new(TopicReference::Name(topic("/nanosat/Sensor")));
                    ok = client.publish(&options, Bytes::from(msg.as_str())).await.is_ok();
                }
            }
        }

        rprintln!("[mqtt] Session closed; retrying in 3 s");
        Timer::after(Duration::from_secs(3)).await;
    }
}

fn topic(name: &str) -> TopicName<'_> {
    TopicName::new(MqttString::from_str(name).unwrap()).unwrap()
}

/// TCP socket for `rust-mqtt` whose `flush` does not wait for the broker ACK.
/// `TcpSocket::flush` does wait for it, and since the client flushes once per message only ~15 of 40 messages/s got out.
struct Transport<'a>(TcpSocket<'a>);

impl embedded_io_async::ErrorType for Transport<'_> {
    type Error = embassy_net::tcp::Error;
}

impl embedded_io_async::Read for Transport<'_> {
    async fn read(&mut self, buf: &mut [u8]) -> Result<usize, Self::Error> {
        self.0.read(buf).await
    }
}

impl embedded_io_async::Write for Transport<'_> {
    async fn write(&mut self, buf: &[u8]) -> Result<usize, Self::Error> {
        self.0.write(buf).await
    }

    async fn flush(&mut self) -> Result<(), Self::Error> {
        Ok(())
    }
}

/// Translates a command message (text) into a `Command`; malformed messages are ignored.
fn handle_command(name: &str, text: &str) {
    let mut values = text.split(',').map(|v| v.trim().parse::<f64>().ok());
    let mut next = || values.next().flatten();
    let cmd = match name {
        "/nanosat/Stop" => {
            match text {
                "1" => IMU_RUNNING.store(false, Ordering::Relaxed),
                "0" => IMU_RUNNING.store(true, Ordering::Relaxed),
                _ => {
                    rprintln!("[mqtt] /nanosat/Stop expects 1 (stop) or 0 (resume): '{}'", text);
                }
            }
            rprintln!("[mqtt] {} '{}' -> BNO055 reading {}", name, text,
                if IMU_RUNNING.load(Ordering::Relaxed) { "active" } else { "paused" });
            return;
        }
        // Component order: x,y,z,w
        "/nanosat/Target" => match (next(), next(), next(), next()) {
            (Some(x), Some(y), Some(z), Some(w)) => {
                Some(Command::Target(Quaternion(nalgebra::Quaternion::new(w, x, y, z).normalize())))
            }
            _ => None,
        },
        "/nanosat/Target/Yaw" => next().map(|deg| Command::Target(Quaternion::from_yaw_deg(deg))),
        "/nanosat/PWM" => next().map(Command::Pwm),
        "/nanosat/Kp_Kd" => match (next(), next()) {
            (Some(kp), Some(kd)) => Some(Command::Gains(kp, kd)),
            _ => None,
        },
        _ => None,
    };
    let result = match cmd.map(|cmd| COMMANDS.try_send(cmd).is_ok()) {
        Some(true) => "-> cmd_in",
        Some(false) => "dropped: command queue full",
        None => "ignored: invalid format",
    };
    rprintln!("[mqtt] {} '{}' {}", name, text, result);
}

/// Writes the sample as JSON and returns its topic.
fn format_telemetry(sample: &Telemetry, out: &mut heapless::String<160>) -> &'static str {
    let quaternion = |out: &mut heapless::String<160>, t: f64, q: &Quaternion| {
        let _ = write!(
            out,
            "{{\"t\":{:.3},\"qw\":{:.5},\"qx\":{:.5},\"qy\":{:.5},\"qz\":{:.5},\"yaw_deg\":{:.3}}}",
            t, q.0.w, q.0.i, q.0.j, q.0.k, q.yaw_deg()
        );
    };
    match sample {
        Telemetry::Q(t, q) => {
            quaternion(out, *t, q);
            "/nanosat/Q"
        }
        Telemetry::QError(t, q) => {
            quaternion(out, *t, q);
            "/nanosat/Q_error"
        }
        Telemetry::Torque(t, v) => {
            let _ = write!(out, "{{\"t\":{:.3},\"tx\":{:.5},\"ty\":{:.5},\"tz\":{:.5}}}", t, v.0.x, v.0.y, v.0.z);
            "/nanosat/Torque"
        }
        Telemetry::Pwm(t, duty) => {
            let _ = write!(out, "{{\"t\":{:.3},\"pwm\":{:.3}}}", t, duty);
            "/nanosat/PWM/Monitoring"
        }
    }
}
