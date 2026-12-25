# Optional analytics ingestion stack

This overlay defines a single-node Kafka KRaft broker, Schema Registry, Kafka
REST Proxy, the `mali.analytics.v1` topic bootstrap Job, and a bounded outbox
publisher CronJob. It is not included in `deploy/base` or
`deploy/production/kustomization.yaml`, and it has not been applied to the
CachyOS cluster.

The broker uses combined broker/controller mode, one replica, plaintext
listeners, a 10 GiB `local-path` volume, and a seven-day / 1 GiB topic retention
cap. This is a lab configuration only. Confluent documents combined KRaft mode
as local experimentation, not a supported production topology. There is no
Kafka authentication, ingress, NodePort, or external listener. NetworkPolicies
limit pod access to the required in-cluster clients. Keep the outbox disabled
until an authorized consumer and durable downstream storage are ready; the
broker volume is not an off-host backup.

The Confluent container environment mapping follows the [Docker image
configuration reference](https://docs.confluent.io/platform/current/installation/docker/config-reference.html).

Before applying this overlay, confirm the host has capacity for the Kafka PVC
and the resource requests shown in the manifests. The existing `mali-opd`
Secret must contain `DATABASE_URL`. Apply only when the storage and retention
policy are approved:

```sh
kubectl apply -n mali-opd -k deploy/optional/analytics
kubectl rollout status -n mali-opd statefulset/mali-analytics-kafka
kubectl rollout status -n mali-opd deployment/mali-analytics-schema-registry
kubectl rollout status -n mali-opd deployment/mali-analytics-rest-proxy
kubectl wait -n mali-opd --for=condition=complete job/mali-analytics-topic-init --timeout=5m
```

Register the checked-in JSON Schema with the Schema Registry. Run the port
forward in one terminal and the script in another:

```sh
kubectl port-forward -n mali-opd service/schema-registry 8081:8081
SCHEMA_REGISTRY_URL=http://127.0.0.1:8081 scripts/register-analytics-schema.sh
```

The publisher CronJob is suspended in its manifest, and the application
ConfigMap still sets `ANALYTICS_OUTBOX_ENABLED=false`. For an intentional
activation, first update the GitOps-managed ConfigMap to enable the outbox,
roll out the app so its environment is refreshed. The publisher manifest has a
placeholder image, so point it at the image the app is running, then unsuspend:

```sh
APP_IMAGE=$(kubectl get deployment mali-opd -n mali-opd \
  -o jsonpath='{.spec.template.spec.containers[?(@.name=="api")].image}')
kubectl set image -n mali-opd cronjob/analytics-outbox-publisher \
  publisher="$APP_IMAGE"
kubectl patch cronjob analytics-outbox-publisher -n mali-opd --type=merge \
  -p '{"spec":{"suspend":false}}'
```

The publisher reads only `DATABASE_URL`; it does not receive the application
Secret wholesale or any OpenRouter credentials. It calls the internal REST
Proxy every five minutes and publishes at most ten rows per run. Keep
`ANALYTICS_OUTBOX_ENABLED=false` and the CronJob suspended until a consumer,
event retention / replay policy, and durable downstream storage are in place.
Airflow, S3-compatible object storage, Iceberg, Trino, and dbt remain outside
this overlay because the lab has no reserved durable analytics target.

To stop scheduled publication, suspend the CronJob before changing the
application setting. Deleting the overlay does not delete the StatefulSet's
PVC automatically; inspect the PVC and its data separately before removing it.
