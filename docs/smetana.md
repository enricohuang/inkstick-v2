# Verify an external Smetana runtime

Pass a local runtime JAR explicitly. The SDK check runs a measured
layout through the included Java bridge and returns the Java, runtime,
and bridge identities. Java 11 or newer is needed for the check.

```sh
node examples/check-smetana.mjs /tools/plantuml-mit.jar
```

[Runnable check](../examples/check-smetana.mjs) · [Public Smetana guide](https://plantuml.com/smetana02)

Rebuild the bridge using a local JDK and the exact runtime identified in
[bridge provenance](../assets/inkstick-smetana-bridge.json).

```sh
python3 scripts/build-smetana-bridge.py /tools/plantuml-mit.jar
```

[Java bridge source](../src/native/smetana/InkstickSmetanaBridge.java) · [Third-party notices](../THIRD_PARTY_NOTICES.md#optional-external-smetana-runtime)

## Render a measured graph

Select `layoutOptions.engine: "smetana"` in versioned JSON,
`.layoutEngine('smetana')` in the builder, or `!pragma layout smetana`
in structural source. Explicit ELK takes precedence over Smetana, and
Smetana takes precedence over VizJs. `RenderOptions.smetana` supplies the
native path separately from the diagram. Measured boxes and caption
reservations cross the bridge. Inkstick routes and draws the diagram.

```sh
node examples/smetana-warehouse.mjs /tools/plantuml-mit.jar > warehouse.svg
```

[Runnable layout](../examples/smetana-warehouse.mjs) · [Provider options](graph-layout-options.md)
