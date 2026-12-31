//! O que a tela lê sem perguntar. Um campo estragado não pode deixar todas as notas sem abrir. As mesmas regras do `servidor.ts`.
use serde_json::{Map, Value, json};

fn lista(v: &Value, serve: &dyn Fn(&Value) -> bool) -> bool { v.is_null() || v.as_array().is_some_and(|a| a.iter().all(serve)) }
fn texto(v: &Value) -> bool { v.is_null() || v.is_string() }
fn objeto(v: &Value) -> bool { v.is_null() || v.is_object() }
/// Um traço ou um elemento de quadro.
fn eh_elemento(e: &Value) -> bool {
    e.is_object() && ["id", "type", "text", "originalText", "link", "fileId"].iter().all(|c| texto(&e[*c])) && (e["type"] != "text" || e["text"].is_string())
        && objeto(&e["customData"]) && objeto(&e["customData"]["momento"]) && lista(&e["points"], &Value::is_array)
}
fn eh_no(no: &Value) -> bool {
    let (Some(tipo), a) = (no["type"].as_str(), &no["attrs"]) else { return false };
    objeto(a)
        && match tipo { "text" => no["text"].is_string(), "material" | "vinculo" => a["id"].is_string(), "kanban" => a.is_object(), "data" => a["dia"].is_string(), "formula" | "equacao" => a["tex"].is_string(), _ => true }
        && lista(&no["content"], &eh_no)
        && lista(&no["marks"], &|m| m.is_object() && (!["risco", "momento"].contains(&m["type"].as_str().unwrap_or("")) || m["attrs"].is_object()) && (m["type"] != "ancora" || m["attrs"]["id"].is_string()) && lista(&m["attrs"]["tracos"], &eh_elemento))
        && lista(&a["tracos"], &eh_elemento) && lista(&a["momentos"], &Value::is_object)
        && lista(&a["colunas"], &|c| c.is_object() && texto(&c["nome"]) && lista(&c["cartoes"], &|x| x.is_object() && ["id", "texto", "nota"].iter().all(|k| texto(&x[*k]))))
}
/// `resto` é o objeto que tem `em` e `propriedades`.
pub fn item_serve(conteudo: &Value, resto: &Value) -> bool {
    objeto(conteudo) && lista(&conteudo["content"], &eh_no) && lista(&conteudo["elementos"], &eh_elemento) && lista(&conteudo["falas"], &|f| f[2].is_string())
        && (resto["em"].is_null() || resto["em"].as_object().is_some_and(|m| m.values().all(Value::is_string))) && (resto["propriedades"].is_null() || resto["propriedades"].as_object().is_some_and(|m| m.values().all(|x| x.is_string() || x.is_number() || x.is_boolean() || x.as_array().is_some_and(|l| l.iter().all(Value::is_string)))))
}

type Conserto = fn(&Value) -> Option<Value>;
fn so(v: &Value, serve: bool) -> Option<Value> { serve.then(|| v.clone()) }
fn um_texto(v: &Value) -> Option<Value> { so(v, v.is_string()) }
fn numero(v: &Value) -> Option<Value> { so(v, v.is_number()) }
fn indice(v: &Value) -> Option<Value> { so(v, v.is_u64()) }
fn ligado(v: &Value) -> Option<Value> { so(v, v.is_boolean()) }
fn cada(v: &Value, conserto: Conserto) -> Option<Value> { Some(v.as_array()?.iter().filter_map(conserto).collect()) }
fn mapa(v: &Value, conserto: Conserto) -> Option<Value> { Some(Value::Object(v.as_object()?.iter().filter_map(|(k, v)| Some((k.clone(), conserto(v)?))).collect())) }
fn textos(v: &Value) -> Option<Value> { cada(v, um_texto) }
fn aba(v: &Value) -> Option<Value> {
    if !v["id"].is_string() { return None }
    let mut a = v.as_object()?.clone();
    a.insert("abertas".into(), textos(&v["abertas"])?);
    a.insert("ativa".into(), indice(&v["ativa"]).unwrap_or(json!(0)));
    Some(Value::Object(a))
}
fn layout(v: &Value) -> Option<Value> {
    if !v["nome"].is_string() { return None }
    let mut l = v.as_object()?.clone();
    l.insert("abas".into(), cada(&v["abas"], aba)?);
    l.insert("aba".into(), indice(&v["aba"]).unwrap_or(json!(0)));
    l.insert("painel".into(), if v["painel"].is_object() { v["painel"].clone() } else { json!({}) });
    Some(Value::Object(l))
}
fn parada(p: &Value) -> Option<Value> {
    let som = p.get("som");
    so(p, ["item", "trecho", "quando"].iter().all(|c| p[*c].is_string()) && som.is_none_or(|s| s["audio"].is_string()))
}
fn campo(nome: &str, v: &Value) -> Option<Value> {
    match nome {
        "proximo" | "alterado" | "icone" | "tema" | "inicio" => um_texto(v),
        "ativa" | "aba" => indice(v),
        "cor" | "lugar" => numero(v),
        "manual" => ligado(v),
        "abertas" | "pastas" | "favoritos" | "recentes" => textos(v),
        "abas" => cada(v, aba),
        "layouts" => cada(v, layout),
        "rolagem" | "cores" => mapa(v, numero),
        "desdobradas" => mapa(v, ligado),
        "icones" | "ordemDe" | "modeloDe" => mapa(v, um_texto),
        "ordens" => mapa(v, textos),
        "parada" => parada(v),
        _ => Some(v.clone()),
    }
}
/// A lista de espaços sem os campos que não servem, e se ela já estava inteira. Nada, se não for uma lista de espaços.
pub fn consertar_estudos(v: &Value) -> Option<(Value, bool)> {
    let lista = v.as_array().filter(|a| !a.is_empty())?;
    let mut saida = vec![];
    for e in lista {
        if e["id"].as_str().is_none_or(str::is_empty) || !e["nome"].is_string() { return None }
        let mut novo: Map<String, Value> = [("proximo", json!("")), ("alterado", json!("")), ("abertas", json!([])), ("ativa", json!(0)), ("rolagem", json!({}))].into_iter().map(|(k, v)| (k.to_string(), v)).collect();
        for (k, v) in e.as_object()? { if let Some(certo) = campo(k, v) { novo.insert(k.clone(), certo); } }
        saida.push(Value::Object(novo));
    }
    let saida = Value::Array(saida);
    let inteira = saida == *v;
    Some((saida, inteira))
}

#[cfg(test)]
mod testes {
    use super::*;
    #[test]
    fn um_campo_estragado_sai_sozinho() {
        let bom = json!({ "id": "e", "nome": "E", "proximo": "", "alterado": "", "abertas": ["n"], "ativa": 0, "rolagem": { "n": 1.5 }, "novidade": { "x": 1 }, "abas": [{ "id": "a", "abertas": ["n"], "ativa": 0 }] });
        assert_eq!(consertar_estudos(&json!([bom])), Some((json!([bom]), true)));
        let mut ruim = bom.clone();
        ruim["pastas"] = json!("não é lista");
        ruim["favoritos"] = json!(["n", 7]);
        ruim["aba"] = json!(-4);
        let mut certo = bom.clone();
        certo["favoritos"] = json!(["n"]);
        assert_eq!(consertar_estudos(&json!([ruim])), Some((json!([certo]), false)));
        for nada in [json!([]), json!({}), json!([{ "nome": "sem id" }])] { assert_eq!(consertar_estudos(&nada), None) }
    }
    #[test]
    fn um_item_estragado_nao_serve() {
        let quadro = |link: Value| json!({ "elementos": [{ "id": "a", "type": "embeddable", "link": link }] });
        assert!(item_serve(&quadro(json!("notas:n")), &json!({ "em": { "A": "" } })) && item_serve(&Value::Null, &json!({})));
        assert!(!item_serve(&quadro(json!(42)), &json!({})) && !item_serve(&json!({}), &json!({ "em": { "A": 1 } })) && !item_serve(&json!({ "content": [{ "type": "vinculo" }] }), &json!({})));
        assert!(!item_serve(&json!({ "content": [{ "type": "text", "text": "a", "marks": [{ "type": "ancora" }] }] }), &json!({})));
        for (p, serve) in [(json!({ "a": [1.5] }), false), (json!({ "a": null }), false), (json!([]), false), (json!({ "a": 9.5, "b": ["x"], "c": true, "d": "y" }), true)] { assert_eq!(item_serve(&json!({}), &json!({ "propriedades": p })), serve) }
        for ruim in [json!({ "type": "kanban" }), json!({ "type": "kanban", "attrs": { "colunas": [{ "cartoes": [{ "texto": 7 }] }] } }), json!({ "type": "espaco", "attrs": { "tracos": [{ "type": "text" }] } })] { assert!(!item_serve(&json!({ "content": [ruim] }), &json!({}))) }
    }
}
