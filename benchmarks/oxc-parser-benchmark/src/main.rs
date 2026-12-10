use std::{hint::black_box, time::Instant};

use oxc_allocator::Allocator;
use oxc_parser::Parser;
use oxc_semantic::SemanticBuilder;
use oxc_span::SourceType;

const PATTERN: &str = "{ function compute(input) { let x = input + 10; while (x > 0) { x = x - 1; } if (x === 0) { return foo.state({value: [x, input]}); } else { return bar(input); } } }\n";

fn report(name: &str, bytes: usize, rounds: usize, elapsed: std::time::Duration) {
    let gbps = bytes as f64 * rounds as f64 / elapsed.as_nanos() as f64;
    println!(
        "{name:20} {gbps:8.3} GB/s  size={bytes} rounds={rounds} ns={}",
        elapsed.as_nanos()
    );
}

fn main() {
    let repetitions = 1_000;
    let rounds = 1_000;
let args: Vec<String> = std::env::args().skip(1).collect();
    let option = |name: &str| args.iter().position(|arg| arg == name)
        .map(|i| args.get(i + 1).expect("missing option value").as_str());
    let source = option("--file").map(|path| std::fs::read_to_string(path).unwrap())
        .unwrap_or_else(|| PATTERN.repeat(repetitions));
    let source_type = match option("--source-type").unwrap_or("js") {
        "js" => SourceType::mjs(), "ts" => SourceType::ts(),
        "tsx" => SourceType::tsx(), other => panic!("unknown source type {other}"),
    };

    let mut allocator = Allocator::default();
    for _ in 0..20 {
        allocator.reset();
        let parsed = Parser::new(&allocator, &source, source_type).parse();
        assert!(parsed.errors.is_empty());
        black_box(&parsed.program);
    }
    let start = Instant::now();
    for _ in 0..rounds {
        allocator.reset();
        let parsed = Parser::new(&allocator, &source, source_type).parse();
        assert!(parsed.errors.is_empty());
        black_box(&parsed.program);
    }
    report("oxc reset+parse", source.len(), rounds, start.elapsed());
    if std::env::args().any(|arg| arg == "--ast-only") { return; }

    let start = Instant::now();
    for _ in 0..rounds {
        let allocator = Allocator::default();
        let parsed = Parser::new(&allocator, &source, source_type).parse();
        assert!(parsed.errors.is_empty());
        black_box(&parsed.program);
    }
    report("oxc cold parse", source.len(), rounds, start.elapsed());

    let mut allocator = Allocator::default();
    let start = Instant::now();
    for _ in 0..rounds {
        allocator.reset();
        let parsed = Parser::new(&allocator, &source, source_type).parse();
        assert!(parsed.errors.is_empty());
        let result = SemanticBuilder::new()
            .with_check_syntax_error(true)
            .build(&parsed.program);
        assert!(result.errors.is_empty());
        black_box(result.semantic.stats());
    }
    report(
        "oxc parse+semantic",
        source.len(),
        rounds,
        start.elapsed(),
    );

    let mut allocator = Allocator::default();
    let start = Instant::now();
    for _ in 0..rounds {
        allocator.reset();
        let parsed = Parser::new(&allocator, &source, source_type).parse();
        assert!(parsed.errors.is_empty());
        let result = SemanticBuilder::new()
            .with_check_syntax_error(true)
            .with_cfg(true)
            .build(&parsed.program);
        assert!(result.errors.is_empty());
        black_box(result.semantic.stats());
        black_box(result.semantic.cfg());
    }
    report(
        "oxc parse+semantic+cfg",
        source.len(),
        rounds,
        start.elapsed(),
    );
}
