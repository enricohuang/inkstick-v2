@startuml
title Harbor dispatch
set namespaceSeparator ::
namespace Harbor::Intake {
  class Manifest
}
class Harbor::Dispatch
Harbor::Intake::Manifest --> ::Harbor::Dispatch : dispatch
@enduml
