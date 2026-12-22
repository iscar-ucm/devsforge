// Rust No-Std code of the Input/Output Handlers of the root coupled model.
// The Handler tab writes `<handler>.rs` (generated) and `<handler>_imp.rs` (user code), asking before overwriting.

const toPascal = name => name.split('_').filter(Boolean).map(s => s[0].toUpperCase() + s.slice(1)).join('');

export class RustNoStdHandlers {
    static ASYNC = 'async';
    static BLOCKING = 'blocking';
    static HOST = 'host';

    // Kinds generated for each runtime; any other kind is reported in the main file as a TODO
    static SUPPORTED = {
        async: { IN: ['function', 'embedded-channel'], OUT: ['callback', 'function'] },
        blocking: { IN: ['function'], OUT: ['callback', 'function'] },
        host: { IN: ['function', 'csv'], OUT: ['callback', 'function', 'csv'] }
    };

    static runtimeOf(typeSimulation) {
        if (typeSimulation === 'Real Time Async') return RustNoStdHandlers.ASYNC;
        if (typeSimulation === 'Real Time Simulation') return RustNoStdHandlers.HOST;
        return RustNoStdHandlers.BLOCKING;
    }

    #struct = '';
    #runtime = RustNoStdHandlers.BLOCKING;
    #typeImports = () => [];
    #inputs = [];
    #outputs = [];
    #unsupported = [];

    /**
     * @param {Object|null} ext - CoupledInterface.describe()
     * @param {string} structName - ident of the `component!` (its bags are `<ident>Input` / `<ident>Output`)
     * @param {string} typeSimulation - Rust No-Std simulation type of the Run tab
     * @param {Function} typeImports - ports -> `use` lines that bring their data types into scope
     */
    constructor(ext, structName, typeSimulation, typeImports) {
        this.#struct = structName;
        this.#runtime = RustNoStdHandlers.runtimeOf(typeSimulation);
        this.#typeImports = typeImports;
        if (!ext) return;

        const typeOf = new Map([...ext.inPorts, ...ext.outPorts].map(p => [p.name, p.dataType || 'Data']));
        const supported = RustNoStdHandlers.SUPPORTED[this.#runtime];
        ext.handlers.forEach(h => {
            if (h.kind === 'none') return;
            const info = {
                ...h,
                pascal: toPascal(h.name),
                ports: h.ports.map(name => ({ name, dataType: typeOf.get(name) || 'Data' }))
            };
            if (!supported[h.direction].includes(h.kind)) this.#unsupported.push(info);
            else if (h.direction === 'IN') this.#inputs.push(info);
            else this.#outputs.push(info);
        });
    }

    isActive() {
        return this.#inputs.length + this.#outputs.length + this.#unsupported.length > 0;
    }

    // ==================== Main file pieces ====================

    // `mod` declarations, placed after the atomic modules
    modules() {
        if (!this.isActive()) return '';
        let code = `// ------------------ Handlers ------------------\n`;
        [...this.#inputs, ...this.#outputs].forEach(h => {
            code += `#[path = "../${h.name}.rs"]\nmod ${h.name};\n`;
        });
        if (this.#inputs.length > 1) code += `#[path = "../input_handler.rs"]\nmod input_handler;\n`;
        this.#unsupported.forEach(h => {
            code += `// TODO: handler \`${h.name}\` (${h.kind}) is not generated yet for this simulation type\n`;
        });
        return `${code}\n`;
    }

    // Commented construction of the handler resources, for the main function
    initLines() {
        const withResources = [...this.#inputs, ...this.#outputs].filter(h => this.#hasResources(h));
        if (withResources.length === 0) return '';
        let code = `    // ------------------ Handlers: init ------------------\n\n`;
        code += `    // TODO: build the resources of each handler (fields in src/<handler>_imp.rs)\n`;
        if (this.#runtime !== RustNoStdHandlers.HOST && this.#inputs.length > 0) {
            code += `    // Cold boot (battery, no debugger): sensors may need time after power-on (BNO055 ~650 ms);\n`;
            code += `    // wait and retry their init instead of unwrap()/expect().\n`;
        }
        withResources.forEach(h => {
            code += `    // let ${h.name}_res = ${h.name}::Resources { /* fields */ };\n`;
        });
        return `${code}\n`;
    }

    /**
     * Rust lines (not commented) of the simulation call with the handlers.
     * @param {string[]} defaultInput - lines of the waiting argument when there is no Input Handler
     * @param {string} spawner - name of the Embassy spawner in the async main
     */
    simulationLines(defaultInput, spawner = '_spawner') {
        const lines = [];
        const hasInputs = this.#inputs.length > 0;
        const single = this.#inputs.length === 1;
        const handlerVar = single ? this.#inputs[0].name : 'input_handler';
        const configArg = this.#runtime === RustNoStdHandlers.HOST ? ['&sim_config'] : [];

        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            this.#inputs.filter(h => h.kind === 'embedded-channel').forEach(h => {
                lines.push(`${spawner}.spawn(${h.name}::task(${h.name}_res).unwrap());`);
            });
        }

        let inputNew = '';
        if (hasInputs) {
            inputNew = single
                ? `${handlerVar}::InputHandler::new(${[...configArg, ...this.#sourceArgs(this.#inputs[0])].join(', ')})`
                : `input_handler::InputHandler::new(${[...configArg, ...this.#inputs.map(h =>
                    `${h.name}::Source::new(${this.#sourceArgs(h).join(', ')})`)].join(', ')})`;
            if (this.#runtime !== RustNoStdHandlers.ASYNC) lines.push(`let mut ${handlerVar} = ${inputNew};`);
        }
        this.#outputs.forEach(h => {
            const arg = h.kind === 'csv' ? '&sim_config' : `${h.name}_res`;
            lines.push(`let mut ${h.name} = ${h.name}::OutputHandler::new(${arg});`);
        });
        if (lines.length > 0) lines.push('');

        let input = defaultInput;
        if (hasInputs) {
            if (this.#runtime === RustNoStdHandlers.ASYNC) input = [inputNew];
            else if (this.#runtime === RustNoStdHandlers.HOST) {
                input = [`xdevs::simulator::std::wait_event(&sim_config, |d, x| ${handlerVar}.handle(d, x))`];
            } else {
                input = [`|t, t_until, x| ${handlerVar}.handle(&sim_config, t, t_until, x)`];
            }
        }

        let output = ['|_| {}'];
        if (this.#outputs.length === 1) output = [`|output| ${this.#outputs[0].name}.propagate(output)`];
        if (this.#outputs.length > 1) {
            output = ['|output| {', ...this.#outputs.map(h => `    ${h.name}.propagate(output);`), '}'];
        }

        const argLines = [];
        [['&sim_config'], input, output].forEach(group => {
            group.forEach((line, i) => argLines.push(i === group.length - 1 ? `${line},` : line));
        });
        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            lines.push('simulator', '    .simulate_rt_async(');
            argLines.forEach(line => lines.push(`        ${line}`));
            lines.push('    )', '    .await;');
        } else {
            lines.push('simulator.simulate_rt(');
            argLines.forEach(line => lines.push(`    ${line}`));
            lines.push(');');
        }
        return lines;
    }

    // ==================== Files ====================

    // [{ path, content, overwrite }] relative to the project folder
    files() {
        const files = [];
        const single = this.#inputs.length === 1;
        this.#inputs.forEach(h => {
            files.push({ path: `src/${h.name}.rs`, content: this.#inputFile(h, single), overwrite: true });
            files.push({ path: `src/${h.name}_imp.rs`, content: this.#inputImpFile(h), overwrite: false });
        });
        if (this.#inputs.length > 1) {
            files.push({ path: 'src/input_handler.rs', content: this.#combinedInputFile(), overwrite: true });
        }
        this.#outputs.forEach(h => {
            files.push({ path: `src/${h.name}.rs`, content: this.#outputFile(h), overwrite: true });
            files.push({ path: `src/${h.name}_imp.rs`, content: this.#outputImpFile(h), overwrite: false });
        });
        return files;
    }

    #inputBag() { return `${this.#struct}Input`; }
    #outputBag() { return `${this.#struct}Output`; }

    #hasResources(h) {
        return h.direction === 'IN' ? ['function', 'embedded-channel'].includes(h.kind) : h.kind !== 'csv';
    }

    #sourceArgs(h) {
        return h.kind === 'function' ? [`${h.name}_res`] : [];
    }

    #header(h, role) {
        return `//! GENERATED BY DEVSFORGE — ${role} Handler \`${h.name}\` (kind: ${h.kind}).\n`
            + `//! Do not edit: overwritten on regeneration. User code goes in \`${h.name}_imp.rs\`.\n\n`;
    }

    #portList(h) {
        return h.ports.length > 0 ? h.ports.map(p => `\`${p.name}: ${p.dataType}\``).join(', ') : 'none';
    }

    #typeImportLines(h) {
        return this.#typeImports(h.ports);
    }

    // ==================== Input Handlers ====================

    #inputFile(h, single) {
        const isAsync = this.#runtime === RustNoStdHandlers.ASYNC;
        const isHost = this.#runtime === RustNoStdHandlers.HOST;
        const imports = [`use crate::${this.#inputBag()};`, ...this.#typeImportLines(h)];
        if (isAsync && h.kind === 'embedded-channel') {
            imports.push('use embassy_sync::blocking_mutex::raw::CriticalSectionRawMutex;');
            imports.push('use embassy_sync::channel::{Channel, Sender};');
        }
        if (isAsync && single) {
            imports.push('use embassy_time::{Duration, Instant, with_deadline};');
            imports.push('use xdevs::simulator::Config;', 'use xdevs::traits::AsyncInput;');
        }
        if (isHost) {
            if (h.kind === 'csv') imports.push('use std::collections::VecDeque;');
            if (single) imports.push('use std::thread;', 'use std::time::{Duration, Instant};', 'use xdevs::simulator::Config;');
            else imports.push('use std::time::Duration;');
        }
        if (this.#runtime === RustNoStdHandlers.BLOCKING && single) {
            imports.push('use esp_hal::time::{Duration, Instant};', 'use xdevs::simulator::Config;');
        }

        let code = this.#header(h, 'Input');
        code += `${imports.join('\n')}\n\n`;
        code += `#[path = "${h.name}_imp.rs"]\nmod ${h.name}_imp;\n`;
        if (this.#hasResources(h)) code += `pub use ${h.name}_imp::Resources;\n`;
        code += `\n${this.#msgBlock(h)}\n${this.#sourceBlock(h)}`;
        if (single) {
            const params = this.#sourceParams(h);
            const init = `Source::new(${params.map(p => p.split(':')[0]).join(', ')})`;
            code += `\n${this.#bridge(h.name, [{ field: 'source', type: 'Source', init, params }], this.#singleHelpers(h))}`;
        }
        return code;
    }

    #sourceParams(h) {
        return h.kind === 'function' ? ['res: Resources'] : [];
    }

    #msgBlock(h) {
        const msg = `${h.pascal}Msg`;
        const inputVar = h.ports.length > 0 ? 'input' : '_input';
        let code = `/// Batch of values injected together, at the same instant, into the root ports.\n`;
        code += `#[derive(Default)]\npub struct ${msg} {\n`;
        h.ports.forEach(p => { code += `    pub ${p.name}: Option<${p.dataType}>,\n`; });
        code += `}\n\nimpl ${msg} {\n`;
        code += `    /// Injects the values present in the batch into the root ports.\n`;
        code += `    pub fn inject(self, ${inputVar}: &mut ${this.#inputBag()}) {\n`;
        h.ports.forEach(p => {
            code += `        if let Some(v) = self.${p.name} {\n`;
            code += `            input.${p.name}.add_value(v).unwrap_or_else(|_| panic!("[${h.name}] Port ${p.name} full"));\n`;
            code += `        }\n`;
        });
        code += `    }\n}\n`;
        return code;
    }

    #sourceBlock(h) {
        const msg = `${h.pascal}Msg`;
        const imp = `${h.name}_imp`;
        const isHost = this.#runtime === RustNoStdHandlers.HOST;

        if (h.kind === 'embedded-channel') {
            const queueSize = parseInt(h.params?.queueSize, 10) > 0 ? parseInt(h.params.queueSize, 10) : 1;
            return `const QUEUE_SIZE: usize = ${queueSize};

static CHANNEL: Channel<CriticalSectionRawMutex, ${msg}, QUEUE_SIZE> = Channel::new();

pub type ${h.pascal}Sender = Sender<'static, CriticalSectionRawMutex, ${msg}, QUEUE_SIZE>;

/// Producer task: loops over the user code \`produce\`.
#[embassy_executor::task]
pub async fn task(mut res: Resources) -> ! {
    let tx = CHANNEL.sender();
    loop {
        ${imp}::produce(&mut res, &tx).await;
    }
}

/// Batch source: the queue filled by the \`task\` task.
pub struct Source;

impl Source {
    pub fn new() -> Self {
        Self
    }

    /// Waits for the next batch from the queue.
    pub async fn receive(&mut self) -> ${msg} {
        CHANNEL.receive().await
    }
}
`;
        }

        if (h.kind === 'csv') {
            const path = (h.params?.path || `data/${h.name}.csv`).replace(/\\/g, '/').replace(/"/g, '');
            return `const CSV_PATH: &str = "${path}";

/// Batch source: the CSV rows, each at its virtual instant \`t\` (first column).
pub struct Source {
    rows: VecDeque<(f64, ${msg})>,
}

impl Source {
    pub const POLL_PERIOD: Option<Duration> = None;

    pub fn new() -> Self {
        let content = std::fs::read_to_string(CSV_PATH)
            .unwrap_or_else(|e| panic!("[${h.name}] Cannot read {CSV_PATH}: {e}"));
        let rows = content
            .lines()
            .skip(1)
            .filter(|line| !line.trim().is_empty())
            .map(|line| {
                let fields: Vec<&str> = line.split(',').map(str::trim).collect();
                ${imp}::parse_row(&fields)
                    .unwrap_or_else(|| panic!("[${h.name}] Invalid CSV row: {line}"))
            })
            .collect();
        Self { rows }
    }

    /// Batch whose virtual instant has already arrived (\`t_row <= t\`), if any.
    pub fn poll(&mut self, t: f64) -> Option<${msg}> {
        match self.rows.front() {
            Some((t_row, _)) if *t_row <= t => self.rows.pop_front().map(|(_, msg)| msg),
            _ => None,
        }
    }

    /// Virtual instant of the next row.
    pub fn next_due(&self) -> Option<f64> {
        self.rows.front().map(|(t_row, _)| *t_row)
    }
}
`;
        }

        // function
        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            return `/// Batch source: the user code \`wait_event\` from \`${imp}.rs\`.
pub struct Source {
    res: Resources,
}

impl Source {
    pub fn new(res: Resources) -> Self {
        Self { res }
    }

    /// Waits for the next external batch.
    pub async fn receive(&mut self) -> ${msg} {
        ${imp}::wait_event(&mut self.res).await
    }
}
`;
        }
        const pollPeriod = parseInt(h.params?.pollPeriodMs, 10) > 0 ? parseInt(h.params.pollPeriodMs, 10) : 1;
        let code = `/// Batch source: the user code \`poll\` from \`${imp}.rs\`.
pub struct Source {
    res: Resources,
}

impl Source {
`;
        if (isHost) code += `    /// How often \`poll\` is called while waiting.\n    pub const POLL_PERIOD: Option<Duration> = Some(Duration::from_millis(${pollPeriod}));\n\n`;
        code += `    pub fn new(res: Resources) -> Self {
        Self { res }
    }

    /// Batch available now, if any.
    pub fn poll(&mut self, _t: f64) -> Option<${msg}> {
        ${imp}::poll(&mut self.res)
    }
`;
        if (isHost) code += `\n    /// Virtual instant of the next batch known in advance (none).\n    pub fn next_due(&self) -> Option<f64> {\n        None\n    }\n`;
        return `${code}}\n`;
    }

    // Helper methods of a bridge that owns a single source in the field `source`
    #singleHelpers(h) {
        const msg = `${h.pascal}Msg`;
        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            return `    async fn receive(&mut self) -> ${msg} {\n        self.source.receive().await\n    }\n`;
        }
        let code = `    fn poll(&mut self, t: f64) -> Option<${msg}> {\n        self.source.poll(t)\n    }\n`;
        if (this.#runtime === RustNoStdHandlers.HOST) {
            code += `
    /// Next instant at which the source should be polled again, not past \`deadline\`.
    fn wake(&self, now: Instant, deadline: Instant) -> Instant {
        let mut wake = deadline;
        if let Some(period) = Source::POLL_PERIOD {
            wake = wake.min(now + period);
        }
        if let Some(t_due) = self.source.next_due() {
            wake = wake.min(self.start + Duration::from_secs_f64(t_due.max(0.0) * self.time_scale));
        }
        wake
    }
`;
        }
        return code;
    }

    // Several Input Handlers share the coordinator through one bridge (xDEVS takes a single input handler)
    #combinedInputFile() {
        const isAsync = this.#runtime === RustNoStdHandlers.ASYNC;
        const isHost = this.#runtime === RustNoStdHandlers.HOST;
        const hs = this.#inputs;
        const imports = [`use crate::${this.#inputBag()};`, `use crate::{${hs.map(h => h.name).join(', ')}};`];
        if (isAsync) {
            imports.push('use embassy_futures::select::{Either, select};');
            imports.push('use embassy_time::{Duration, Instant, with_deadline};');
            imports.push('use xdevs::simulator::Config;', 'use xdevs::traits::AsyncInput;');
        } else if (isHost) {
            imports.push('use std::thread;', 'use std::time::{Duration, Instant};', 'use xdevs::simulator::Config;');
        } else {
            imports.push('use esp_hal::time::{Duration, Instant};', 'use xdevs::simulator::Config;');
        }

        let code = `//! GENERATED BY DEVSFORGE — combination of the Input Handlers ${hs.map(h => `\`${h.name}\``).join(', ')}.\n`;
        code += `//! Do not edit: overwritten on regeneration.\n\n`;
        code += `${imports.join('\n')}\n\n`;

        code += `/// Batch from any of the Input Handlers.\nenum Event {\n`;
        hs.forEach(h => { code += `    ${h.pascal}(${h.name}::${h.pascal}Msg),\n`; });
        code += `}\n\nimpl Event {\n    fn inject(self, input: &mut ${this.#inputBag()}) {\n        match self {\n`;
        hs.forEach(h => { code += `            Event::${h.pascal}(msg) => msg.inject(input),\n`; });
        code += `        }\n    }\n}\n\n`;

        let helpers;
        if (isAsync) {
            const expr = i => (i === hs.length - 1
                ? `self.${hs[i].name}.receive()`
                : `select(self.${hs[i].name}.receive(), ${expr(i + 1)})`);
            const pattern = i => {
                const inner = i === hs.length - 1 ? 'msg' : 'Either::First(msg)';
                return `${'Either::Second('.repeat(i)}${inner}${')'.repeat(i)}`;
            };
            helpers = `    async fn receive(&mut self) -> Event {\n        match ${expr(0)}.await {\n`;
            hs.forEach((h, i) => {
                helpers += `            ${pattern(i)} => Event::${h.pascal}(msg),\n`;
            });
            helpers += `        }\n    }\n`;
        } else {
            helpers = `    fn poll(&mut self, t: f64) -> Option<Event> {\n`;
            hs.forEach(h => {
                helpers += `        if let Some(msg) = self.${h.name}.poll(t) {\n            return Some(Event::${h.pascal}(msg));\n        }\n`;
            });
            helpers += `        None\n    }\n`;
            if (isHost) {
                helpers += `\n    /// Next instant at which the sources should be polled again, not past \`deadline\`.\n`;
                helpers += `    fn wake(&self, now: Instant, deadline: Instant) -> Instant {\n        let mut wake = deadline;\n`;
                hs.forEach(h => {
                    helpers += `        if let Some(period) = ${h.name}::Source::POLL_PERIOD {\n            wake = wake.min(now + period);\n        }\n`;
                    helpers += `        if let Some(t_due) = self.${h.name}.next_due() {\n`;
                    helpers += `            wake = wake.min(self.start + Duration::from_secs_f64(t_due.max(0.0) * self.time_scale));\n        }\n`;
                });
                helpers += `        wake\n    }\n`;
            }
        }

        const sources = hs.map(h => ({ field: h.name, type: `${h.name}::Source`, init: h.name, params: [`${h.name}: ${h.name}::Source`] }));
        return code + this.#bridge('input_handler', sources, helpers);
    }

    /**
     * Struct `InputHandler` that times the waits of the coordinator. Its helpers provide
     * `receive()` (async) or `poll(t)` / `wake(now, deadline)` (host, blocking) over the sources.
     */
    #bridge(label, sources, helpers) {
        const bag = this.#inputBag();
        const fields = sources.map(s => `    ${s.field}: ${s.type},\n`).join('');
        const inits = sources.map(s => (s.field === s.init ? `            ${s.field},\n` : `            ${s.field}: ${s.init},\n`)).join('');
        const params = sources.flatMap(s => s.params);

        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            return `/// Bridge between the Input Handlers and the real-time coordinator.
///
/// Waits for a batch up to \`t_until\` at most. With no event it returns \`t_until\`;
/// with an event it injects it and returns the virtual instant at which it arrived (\`t <= t_until\`).
pub struct InputHandler {
${fields}    last_rt: Option<Instant>,
}

impl InputHandler {
    pub fn new(${params.join(', ')}) -> Self {
        Self {
${inits}            last_rt: None,
        }
    }

${helpers}}

impl AsyncInput for InputHandler {
    type Input = ${bag};

    async fn handle(
        &mut self,
        config: &Config,
        t_from: f64,
        t_until: f64,
        input: &mut Self::Input,
    ) -> f64 {
        let last_rt = self.last_rt.unwrap_or_else(Instant::now);
        let wait_s = (t_until - t_from) * config.time_scale;

        let received = if wait_s.is_finite() {
            let next_rt = last_rt + Duration::from_micros((wait_s * 1e6) as u64);
            match with_deadline(next_rt, self.receive()).await {
                Ok(event) => event,
                Err(_) => {
                    if let Some(max_jitter) = config.max_jitter {
                        let jitter = Instant::now().saturating_duration_since(next_rt);
                        if jitter.as_micros() > max_jitter.as_micros() as u64 {
                            panic!("[${label}] Jitter too high: {} us", jitter.as_micros());
                        }
                    }
                    self.last_rt = Some(next_rt);
                    return t_until;
                }
            }
        } else {
            self.receive().await
        };

        received.inject(input);
        let now = Instant::now();
        self.last_rt = Some(now);
        let elapsed_s = now.saturating_duration_since(last_rt).as_micros() as f64 / 1e6;
        f64::min(t_from + elapsed_s / config.time_scale, t_until)
    }
}
`;
        }

        if (this.#runtime === RustNoStdHandlers.HOST) {
            return `/// Bridge between the Input Handlers and \`xdevs::simulator::std::wait_event\`.
///
/// Receives the maximum wait until the next internal event and returns earlier if a batch arrives,
/// which is injected at its virtual instant.
pub struct InputHandler {
${fields}    start: Instant,
    time_scale: f64,
}

impl InputHandler {
    pub fn new(${['config: &Config', ...params].join(', ')}) -> Self {
        Self {
${inits}            start: Instant::now(),
            time_scale: config.time_scale,
        }
    }

${helpers}
    pub fn handle(&mut self, max_wait: Duration, input: &mut ${bag}) {
        let deadline = Instant::now() + max_wait;
        loop {
            let now = Instant::now();
            let t = now.duration_since(self.start).as_secs_f64() / self.time_scale;
            if let Some(event) = self.poll(t) {
                event.inject(input);
                return;
            }
            if now >= deadline {
                return;
            }
            thread::sleep(self.wake(now, deadline).saturating_duration_since(now));
        }
    }
}
`;
        }

        return `/// Bridge between the Input Handlers and \`Simulator::simulate_rt\` (busy waiting).
///
/// Polls the sources up to \`t_until\`. With no event it returns \`t_until\`;
/// with an event it injects it and returns the virtual instant at which it arrived (\`t <= t_until\`).
pub struct InputHandler {
${fields}    last_rt: Option<Instant>,
}

impl InputHandler {
    pub fn new(${params.join(', ')}) -> Self {
        Self {
${inits}            last_rt: None,
        }
    }

${helpers}
    pub fn handle(&mut self, config: &Config, t_from: f64, t_until: f64, input: &mut ${bag}) -> f64 {
        let last_rt = *self.last_rt.get_or_insert_with(Instant::now);
        let wait_s = (t_until - t_from) * config.time_scale;
        let next_rt = wait_s
            .is_finite()
            .then(|| last_rt + Duration::from_micros((wait_s * 1e6) as u64));
        loop {
            let now = Instant::now();
            if let Some(next_rt) = next_rt {
                if now >= next_rt {
                    if let Some(max_jitter) = config.max_jitter {
                        let jitter = (now - next_rt).as_micros();
                        if u128::from(jitter) > max_jitter.as_micros() {
                            panic!("[${label}] Jitter too high: {} us", jitter);
                        }
                    }
                    self.last_rt = Some(next_rt);
                    return t_until;
                }
            }
            let t = t_from + (now - last_rt).as_micros() as f64 / 1e6 / config.time_scale;
            if let Some(event) = self.poll(t) {
                event.inject(input);
                self.last_rt = Some(now);
                return f64::min(t, t_until);
            }
        }
    }
}
`;
    }

    #inputImpFile(h) {
        const msg = `${h.pascal}Msg`;
        let code = `//! User code of the Input Handler \`${h.name}\`: DEVSForge only overwrites it if confirmed.\n\n#![allow(unused_variables)]\n\n`;
        const resources = `/// Resources owned by the handler (initialized in \`main\`).
pub struct Resources {
    // TODO: drivers, peripherals, buffers...
}
`;
        if (h.kind === 'embedded-channel') {
            return `${code}use super::${h.pascal}Sender;
use embassy_time::{Duration, Timer};

${resources}
/// Reads the external source and sends each sample as a single batch:
/// \`tx.send(super::${msg} { .. }).await\`. Root ports: ${this.#portList(h)}.
pub async fn produce(res: &mut Resources, tx: &${h.pascal}Sender) {
    // TODO: read the source and send the batch
    Timer::after(Duration::from_secs(1)).await;
}
`;
        }
        if (h.kind === 'csv') {
            return `${code}use super::${msg};

/// Converts a CSV row (without the header) into \`(t, batch)\`, with \`t\` in virtual seconds.
/// Root ports: ${this.#portList(h)}. Returns \`None\` if the row is not valid.
pub fn parse_row(fields: &[&str]) -> Option<(f64, ${msg})> {
    let t = fields.first()?.parse().ok()?;
    // TODO: read the remaining columns and fill in the ports
    Some((t, ${msg}::default()))
}
`;
        }
        if (this.#runtime === RustNoStdHandlers.ASYNC) {
            return `${code}use super::${msg};

${resources}
/// Waits for the next external event and returns it as a single batch.
/// Root ports: ${this.#portList(h)}; fill in only those that carry a value.
/// The coordinator cancels this wait when the next internal event arrives.
pub async fn wait_event(res: &mut Resources) -> ${msg} {
    // TODO: wait for and read the external source
    core::future::pending().await
}
`;
        }
        return `${code}use super::${msg};

${resources}
/// Returns the batch available now, if any. Must return promptly: do not block here.
/// Root ports: ${this.#portList(h)}; fill in only those that carry a value.
pub fn poll(res: &mut Resources) -> Option<${msg}> {
    // TODO: poll the external source
    None
}
`;
    }

    // ==================== Output Handlers ====================

    #outputFile(h) {
        const bag = this.#outputBag();
        const imp = `${h.name}_imp`;
        const outputVar = h.ports.length > 0 ? 'output' : '_output';
        let code = this.#header(h, 'Output');

        if (h.kind === 'csv') {
            const base = (h.params?.path || `output/${h.name}.csv`).replace(/\\/g, '/').replace(/"/g, '');
            const pathOf = port => (h.ports.length === 1 ? base : base.replace(/(\.[^./]*)?$/, ext => `_${port}${ext || ''}`));
            const constOf = port => (h.ports.length === 1 ? 'CSV_PATH' : `CSV_PATH_${port.toUpperCase()}`);
            code += `use crate::${bag};\nuse std::fs::File;\nuse std::io::{BufWriter, Write};\nuse std::time::Instant;\nuse xdevs::simulator::Config;\n\n`;
            code += `#[path = "${imp}.rs"]\nmod ${imp};\n\n`;
            h.ports.forEach(p => { code += `const ${constOf(p.name)}: &str = "${pathOf(p.name)}";\n`; });
            if (h.ports.length > 0) code += `\n`;
            code += `/// Writes one row per output value: \`t_rt\` (scaled real time) + user columns.\n`;
            code += `pub struct OutputHandler {\n`;
            h.ports.forEach(p => { code += `    ${p.name}: BufWriter<File>,\n`; });
            code += `    start: Instant,\n    time_scale: f64,\n}\n\nimpl OutputHandler {\n`;
            code += `    pub fn new(config: &Config) -> Self {\n        Self {\n`;
            h.ports.forEach(p => {
                code += `            ${p.name}: create(${constOf(p.name)}, ${imp}::HEADER_${p.name.toUpperCase()}),\n`;
            });
            code += `            start: Instant::now(),\n            time_scale: config.time_scale,\n        }\n    }\n\n`;
            code += `    pub fn propagate(&mut self, ${outputVar}: &${bag}) {\n`;
            if (h.ports.length > 0) {
                code += `        let t_rt = self.start.elapsed().as_secs_f64() / self.time_scale;\n`;
                h.ports.forEach(p => {
                    code += `        for value in output.${p.name}.get_values() {\n`;
                    code += `            writeln!(self.${p.name}, "{t_rt:.4},{}", ${imp}::format_${p.name}(value)).unwrap();\n`;
                    code += `        }\n`;
                });
            }
            code += `    }\n}\n`;
            if (h.ports.length > 0) {
                code += `
fn create(path: &str, header: &str) -> BufWriter<File> {
    if let Some(dir) = std::path::Path::new(path).parent() {
        std::fs::create_dir_all(dir).unwrap_or_else(|e| panic!("[${h.name}] {}: {e}", dir.display()));
    }
    let file = File::create(path).unwrap_or_else(|e| panic!("[${h.name}] {path}: {e}"));
    let mut writer = BufWriter::new(file);
    writeln!(writer, "t_rt,{header}").unwrap();
    writer
}
`;
            }
            return code;
        }

        code += `use crate::${bag};\n\n#[path = "${imp}.rs"]\nmod ${imp};\npub use ${imp}::Resources;\n\n`;
        code += h.kind === 'callback'
            ? `/// Dispatches each value of the output root ports to its \`on_<port>\` callback.\n`
            : `/// Hands the model output to the user code \`propagate\`.\n`;
        code += `pub struct OutputHandler {\n    res: Resources,\n}\n\nimpl OutputHandler {\n`;
        code += `    pub fn new(res: Resources) -> Self {\n        Self { res }\n    }\n\n`;
        if (h.kind === 'callback') {
            code += `    pub fn propagate(&mut self, ${outputVar}: &${bag}) {\n`;
            h.ports.forEach(p => {
                code += `        for value in output.${p.name}.get_values() {\n`;
                code += `            ${imp}::on_${p.name}(&mut self.res, *value);\n`;
                code += `        }\n`;
            });
        } else {
            code += `    pub fn propagate(&mut self, output: &${bag}) {\n`;
            code += `        ${imp}::propagate(&mut self.res, output);\n`;
        }
        code += `    }\n}\n`;
        return code;
    }

    #outputImpFile(h) {
        let code = `//! User code of the Output Handler \`${h.name}\`: DEVSForge only overwrites it if confirmed.\n\n#![allow(unused_variables)]\n\n`;
        const resources = `/// Resources owned by the handler (initialized in \`main\`).
pub struct Resources {
    // TODO: drivers, peripherals, buffers...
}
`;
        const imports = this.#typeImportLines(h);

        if (h.kind === 'csv') {
            if (imports.length > 0) code += `${imports.join('\n')}\n\n`;
            h.ports.forEach((p, i) => {
                if (i > 0) code += `\n`;
                code += `/// Columns of \`${p.name}\` in the CSV, after \`t_rt\`.\n`;
                code += `pub const HEADER_${p.name.toUpperCase()}: &str = "${p.name}";\n\n`;
                code += `/// Formats a value of \`${p.name}\` with the columns of \`HEADER_${p.name.toUpperCase()}\`.\n`;
                code += `pub fn format_${p.name}(value: &${p.dataType}) -> String {\n`;
                code += `    // TODO: e.g. format!("{:e},{:e}", value.x, value.y)\n    String::new()\n}\n`;
            });
            return code;
        }

        if (h.kind === 'callback') {
            if (imports.length > 0) code += `${imports.join('\n')}\n\n`;
            code += resources;
            h.ports.forEach(p => {
                code += `\n/// Runs inside the coordinator for each value of \`${p.name}\`: must be fast.\n`;
                code += `pub fn on_${p.name}(res: &mut Resources, value: ${p.dataType}) {\n    // TODO: apply the value, saturated to the actuator safe range\n}\n`;
            });
            return code;
        }

        code += `use crate::${this.#outputBag()};\n\n${resources}\n`;
        code += `/// Runs inside the coordinator after each output function: must be fast.\n`;
        code += `/// Root ports: ${this.#portList(h)} (\`output.<port>.get_values()\`).\n`;
        code += `pub fn propagate(res: &mut Resources, output: &${this.#outputBag()}) {\n    // TODO: consume the output\n}\n`;
        return code;
    }
}
