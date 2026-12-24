//! Grava o microfone direto no disco, em WAV, sem passar pela página.
//! `gravar arquivo.wav segundos` grava. `conferir arquivo.wav hertz` procura falhas num tom puro.
use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use std::fs::File;
use std::io::{Read, Seek, SeekFrom, Write};
use std::sync::mpsc;
use std::time::{Duration, Instant};

/// WAV de 32 bits em ponto flutuante. O cabeçalho é refeito a cada gravada, então o arquivo serve mesmo se o programa cair.
struct Wav { arquivo: File, bytes: u32 }
impl Wav {
    fn novo(caminho: &str, taxa: u32, canais: u16) -> std::io::Result<Self> {
        let mut c = Vec::with_capacity(44);
        c.extend(b"RIFF\0\0\0\0WAVEfmt \x10\0\0\0\x03\0");
        c.extend(canais.to_le_bytes());
        c.extend(taxa.to_le_bytes());
        c.extend((taxa * canais as u32 * 4).to_le_bytes());
        c.extend((canais * 4).to_le_bytes());
        c.extend(b"\x20\0data\0\0\0\0");
        let mut arquivo = File::create(caminho)?;
        arquivo.write_all(&c)?;
        Ok(Self { arquivo, bytes: 0 })
    }
    fn juntar(&mut self, som: &[f32]) -> std::io::Result<()> {
        let b: Vec<u8> = som.iter().flat_map(|v| v.to_le_bytes()).collect();
        self.arquivo.seek(SeekFrom::End(0))?;
        self.arquivo.write_all(&b)?;
        self.bytes += b.len() as u32;
        for (onde, valor) in [(4, self.bytes + 36), (40, self.bytes)] {
            self.arquivo.seek(SeekFrom::Start(onde))?;
            self.arquivo.write_all(&valor.to_le_bytes())?;
        }
        Ok(())
    }
}
fn gravar(caminho: &str, segundos: f32) {
    let inicio = Instant::now();
    let mic = cpal::default_host().default_input_device().expect("sem microfone");
    let ajuste = mic.default_input_config().expect("sem ajuste");
    let (taxa, canais) = (ajuste.sample_rate(), ajuste.channels());
    // quem ouve o microfone nunca espera o disco
    let (envia, recebe) = mpsc::channel::<Vec<f32>>();
    let fluxo = mic.build_input_stream(ajuste.into(), move |d: &[f32], _| { let _ = envia.send(d.to_vec()); }, |e| eprintln!("microfone: {e}"), None).expect("não abriu");
    fluxo.play().unwrap();
    let mut wav = Wav::novo(caminho, taxa, canais).unwrap();
    let (mut espera, mut primeira, mut pior) = (Vec::new(), None, 0f32);
    let mut ultima = Instant::now();
    while inicio.elapsed().as_secs_f32() < segundos {
        if let Ok(d) = recebe.recv_timeout(Duration::from_millis(100)) {
            primeira.get_or_insert_with(|| inicio.elapsed());
            espera.extend(d);
        }
        if ultima.elapsed() >= Duration::from_millis(500) && !espera.is_empty() {
            let t = Instant::now();
            wav.juntar(&espera).unwrap();
            pior = pior.max(t.elapsed().as_secs_f32() * 1000.0);
            espera.clear();
            ultima = Instant::now();
        }
    }
    wav.juntar(&espera).unwrap();
    println!("{taxa} Hz, {canais} canal(is), primeiro som em {} ms, gravada mais lenta {pior:.2} ms", primeira.map_or(0, |d| d.as_millis()));
}
fn conferir(caminho: &str, hertz: f64) {
    let mut b = Vec::new();
    File::open(caminho).unwrap().read_to_end(&mut b).unwrap();
    let n32 = |i: usize| u32::from_le_bytes(b[i..i + 4].try_into().unwrap());
    let (taxa, canais, declarado) = (n32(24) as f64, b[22] as usize, n32(40) as usize);
    let som: Vec<f64> = b[44..44 + declarado].chunks_exact(4 * canais).map(|c| f32::from_le_bytes(c[..4].try_into().unwrap()) as f64).collect();
    let comeco = som.iter().position(|v| v.abs() > 0.05).unwrap_or(som.len()) + taxa as usize / 5;
    let som = som.get(comeco..).unwrap_or(&[]);
    // num tom puro, cada amostra é previsível pelas duas anteriores; um pedaço faltando quebra a previsão
    let k = 2.0 * (std::f64::consts::TAU * hertz / taxa).cos();
    let falhas = som.windows(3).filter(|w| (w[2] - (k * w[1] - w[0])).abs() > 0.004).count();
    println!("{:.2} s de som, {falhas} falhas, nível {:.2}, cabeçalho {}", som.len() as f64 / taxa, som.iter().fold(0f64, |a, v| a.max(v.abs())), if declarado + 44 == b.len() { "certo" } else { "atrasado, mas legível" });
}
fn main() {
    let a: Vec<String> = std::env::args().collect();
    match a.get(1).map(String::as_str) {
        Some("gravar") => gravar(&a[2], a[3].parse().unwrap()),
        Some("conferir") => conferir(&a[2], a[3].parse().unwrap()),
        _ => eprintln!("gravar arquivo.wav segundos · conferir arquivo.wav hertz"),
    }
}
