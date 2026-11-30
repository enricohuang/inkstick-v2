@startuml
title Registry handoff
Harbor.Registry ..> Harbor.Port : inspect
class Harbor.Registry {
  +reference: String
}
interface Harbor.Port
@enduml
