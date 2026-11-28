@startuml
node "Freezer controller" as Freezer {
  portin "温度読み取り" as sensor
  portout "Condition report" as report
}
node Probe
node Recorder
Probe --> sensor : samples
report --> Recorder : confirms
@enduml
