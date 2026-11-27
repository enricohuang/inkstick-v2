node "Edge computer" as Edge {
  node "JavaScript runtime" as Runtime <<executionEnvironment>> {
    artifact "tracking.tgz" as Service {
      artifact "manifest.json" as Manifest
    }
  }
}
node "Tracking store" as Store
artifact "schema.sql" as Migration
Edge -- Store : secure channel
Migration ..> Store : <<deploy>>
