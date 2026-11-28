@startuml
<style>
port {
  .Intake {
    BackgroundColor #f6d9c4
    LineColor #923927
    FontColor #492e24
  }
  .Reporting {
    BackgroundColor #dce8cd
    LineColor #4b7131
    FontColor #27460d
  }
}
</style>

component "Crate registry" as Registry {
  portin "New receipt" as receipt <<Intake>><<Reporting>>
  portout "Inventory notice" as notice <<Reporting>>
}
component Depot
component Clerk
Depot --> receipt
notice --> Clerk
@enduml
