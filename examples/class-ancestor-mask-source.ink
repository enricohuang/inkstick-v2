@startuml
title Dispatch access review

package Sorting {
  class "Dispatch worksheet" as Worksheet
  class "Storage procedure" as Procedure
  Worksheet -- Procedure : uses
}

class "Public board" as Board
hide Sorting
@enduml
