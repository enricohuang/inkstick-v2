@startuml
<style>
timingDiagram {
  timeline {
    LineColor #174573
    LineThickness 4
    LineStyle 8-3
    FontColor #236764
    FontSize 18
  }
}
</style>
title Door seal inspection
robust "Seal inspection" as Seal
manual time-axis
@0
Seal is "Waiting for scan"
@4
Seal is "Scan complete"
@12
Seal is Released
@enduml
