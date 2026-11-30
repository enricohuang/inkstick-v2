@startuml
title Freight intake
namespace "Freight office" as Freight {
  package Intake {
    class Manifest
    class Gate
    Manifest -- Gate
  }
}
@enduml
