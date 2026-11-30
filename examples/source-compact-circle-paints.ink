title Confirm the return inspection
<style>
stateDiagram {
  circle {
    LineColor SeaGreen
    LineThickness 2
    LineStyle 4-2
  }
  start {
    BackgroundColor LightBlue
  }
  end {
    LineStyle solid
  }
}
</style>
state "Inspect the return label" as Inspect
state "Confirm the checkout" as Confirm
[*] --> Inspect
Inspect --> Confirm
Confirm --> [*]
