@startuml(id=intake) guides/dispatch.svg
title Dispatch intake
page 2x1
class "Receipt" as Receipt {
  +number: Integer
}
@enduml

@startuml(id=storage) guides/dispatch.svg
title Storage schedule
class "Bin" as Bin {
  +capacity: Integer
}
interface Storage
Bin ..|> Storage
@enduml
