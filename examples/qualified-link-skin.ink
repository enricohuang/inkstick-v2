@startuml
title Counter guide permissions
skinparam hyperlinkColor<<review>> #9d3c67
skinparam hyperlinkUnderline<<review>> false
skinparam hyperlinkColor #256050
skinparam hyperlinkUnderline 2
class "[[https://example.org/intake Intake guide]]" as Intake <<Review>> {
  register = [[https://example.org/register Open register]]
}
class "[[https://example.org/dispatch Dispatch notes]]" as Dispatch
Intake --> Dispatch : forwards
@enduml
