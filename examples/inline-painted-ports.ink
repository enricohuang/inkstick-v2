@startuml
<style>
port {
  BackgroundColor #e7f7eb
  LineColor #345e42
}
</style>

component "Crate classifier" as Classifier {
  portin "Photo received" as photo#f6dcca|fff4da
  portout "Classification sent" as label #back:mistyrose;line:navy
}
component "Loader" as Loader
component "Inventory" as Inventory
Loader --> photo
label --> Inventory
@enduml
