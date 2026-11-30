# Parallel workflow branches

Use `fork` to start parallel branches and `fork again` to open
each additional branch from the same ForkNode. `end fork` joins
continuing branches with a JoinNode. `end merge` continues through a
MergeNode. Each branch keeps its own flow and may end independently.

```plantuml
start
fork
  :Count the loaded parcels;
fork again
  :Review the signed receipts;
end fork
:Release the shipment;
stop
```

Run `npm run examples -- source-workflow-fork` for the
[complete example](../examples/source-workflow-fork.ink).

[PlantUML Activity parallel processing](https://plantuml.com/activity-diagram-beta#parallel-processing)
· [OMG UML 2.5.1 §§15.3.3.3–15.3.3.5 Fork, Join and Merge Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)
