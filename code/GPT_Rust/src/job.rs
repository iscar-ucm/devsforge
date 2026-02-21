use std::str::FromStr;

#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Job(pub usize, pub f64);

impl std::fmt::Display for Job {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "({}, {})", self.0, self.1)
    }
}

pub struct ParseError();

impl FromStr for Job {
    type Err = ParseError;

    fn from_str(s: &str) -> Result<Self, Self::Err> {
        // parse something like "(id, time)"
        let s = s.trim();
        if s.starts_with('(') && s.ends_with(')') {
            let s = &s[1..s.len() - 1];
            let mut parts = s.split(',');
            let id = parts
                .next()
                .ok_or(ParseError())?
                .trim()
                .parse()
                .map_err(|_| ParseError())?;
            let time = parts
                .next()
                .ok_or(ParseError())?
                .trim()
                .parse()
                .map_err(|_| ParseError())?;
            if parts.next().is_none() {
                Ok(Self(id, time))
            } else {
                Err(ParseError())
            }
        } else {
            Err(ParseError())
        }
    }
}
