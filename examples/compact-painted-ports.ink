@startuml
<style>
componentDiagram {
  port {
    BackgroundColor #f8d9be|#fef2da
    LineColor #704926
    FontColor #513921
    FontSize 16
  }
}
</style>

component "Sorting lane" as Lane {
  portin "Arriving parcel" as intake
  portout "Checked parcel" as dispatch
}
component "Loading dock" as Dock
component "Intake register" as Register
Dock --> intake
dispatch --> Register
@enduml
