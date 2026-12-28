# Observabilidade

Stack local de métricas e alertas da API, adicionada pela combinação:

```bash
cp .env.example .env   # defina GRAFANA_ADMIN_PASSWORD (obrigatória) e os demais segredos
docker compose -f docker-compose.yml -f docker-compose.observability.yml up -d
```

Tudo o que é adicionado só é alcançável dentro da rede do Docker; as únicas portas publicadas no host são **Grafana** (`127.0.0.1:3000`) e **Alertmanager** (`127.0.0.1:9093`), vinculadas apenas à interface local. O Prometheus não publica porta (fica só na rede interna).

## Componentes

| Serviço | Endereço | Função |
|---------|----------|--------|
| Prometheus (`prom/prometheus:v3.17.0`) | interno (`prometheus:9090`) | Raspa o endpoint `/actuator/prometheus` do serviço `api` (porta 8080) a cada 15s e avalia `alert_rules.yml` |
| Alertmanager (`prom/alertmanager:v0.35.1`) | <http://localhost:9093> | Agrupa alertas do Prometheus, aplica inibição e encaminha aos receivers |
| Grafana (`grafana/grafana:13.4.0`) | <http://localhost:3000> | Datasources Prometheus/Alertmanager e dashboard *E-commerce API* provisionados |
| API | interno (`api:8080`) | Expõe `/actuator/prometheus` sem autenticação graças a `METRICS_SCRAPE_ENABLED=true` |

Credenciais do Grafana: `GRAFANA_ADMIN_USER` e `GRAFANA_ADMIN_PASSWORD` do `.env` — a senha é obrigatória e **não há mais default `admin/admin`**. A criação de usuários e o acesso anônimo ficam desabilitados.

## Alertas

As regras ficam em [`prometheus/alert_rules.yml`](prometheus/alert_rules.yml):

| Alerta | Severidade | Condição | O que indica |
|--------|-----------|----------|--------------|
| `ApiDown` | critical | `up{job="ecommerce-api"} == 0` por 1 min | API fora do ar ou inacessível ao Prometheus |
| `HighAuthFailureRate` | warning | `rate(ecommerce_auth_attempts_total{result="failure"}[5m]) > 0.1` por 5 min | Possível força bruta/credential stuffing |
| `High5xxRate` | critical | `sum by (instance)(rate(http_server_requests_seconds_count{status=~"5.."}[5m])) > 1` por 5 min | Erros internos acima de 1 req/s |
| `HighLatency` | warning | p95 de `http_server_requests_seconds_bucket` > 1s por 10 min | Degradação de latência |
| `HighHeapUsage` | warning | Uso de heap JVM > 90% por 10 min | Pressão de memória / vazamento |

Também há uma regra de inibição no Alertmanager: enquanto existir um alerta `critical` ativo, os alertas `warning` ficam inibidos para reduzir ruído.

## Notificações (Alertmanager)

Por padrão, [`prometheus/alertmanager.yml`](prometheus/alertmanager.yml) usa um receiver `default` vazio: os alertas são visíveis na UI do Alertmanager, porém não disparam e-mail/Slack/webhook. Para receber notificações reais:

1. Use o exemplo pronto [`prometheus/alertmanager.webhook.example.yml`](prometheus/alertmanager.webhook.example.yml), trocando a URL pelo seu endpoint (Slack relay, n8n, PagerDuty bridge etc.).
2. Aponte o volume `./observability/prometheus/alertmanager.yml` no `docker-compose.observability.yml` para o arquivo com o receiver real (ou substitua o conteúdo do `alertmanager.yml`) e recrie o serviço `alertmanager`.
3. Valide a configuração antes de subir:

   ```bash
   docker run --rm -v "$PWD/observability/prometheus:/config" prom/alertmanager:v0.35.1 \
     amtool check-config /config/alertmanager.webhook.example.yml
   ```

Opcionalmente, descomente um dos receivers de **Slack** ou **e-mail** em `alertmanager.yml` e ajuste `route.receiver`. O Alertmanager **não expande variáveis de ambiente** dentro do YAML — informe a URL/credencial no arquivo carregado (ou gere o arquivo no seu deploy).

Para validar Prometheus e regras localmente:

```bash
docker run --rm -v "$PWD/observability/prometheus:/config" prom/prometheus:v3.17.0 \
  promtool check config /config/prometheus.yml
```
