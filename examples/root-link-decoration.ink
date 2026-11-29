@startuml
<style>
root {
  HyperlinkUnderlineThickness 0
}
sequenceDiagram {
  element {
    HyperlinkUnderlineStyle 4-2
  }
}
</style>
skinparam hyperlinkUnderline 2
title [[https://example.org/review Dispatch review]]
participant Dispatcher
participant Gate
Dispatcher -> Gate : [[https://example.org/receipt Reconcile gate receipt]]
@enduml
