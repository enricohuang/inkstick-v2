@startuml
title [[https://example.org/depot Depot instructions]]
<style>
title {
  HyperlinkUnderlineThickness 1.5
  HyperlinkUnderlineStyle 3-2
}
sequenceDiagram {
  arrow {
    HyperlinkUnderlineThickness 3
    HyperlinkUnderlineStyle 5-2
  }
}
</style>
participant "Depot desk" as Desk
participant "Freight office" as Office
Desk -> Office : [[https://example.org/receipt Inspect freight receipt]]
Office --> Desk : Confirm loading window
@enduml
