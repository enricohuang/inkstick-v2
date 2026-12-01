@startuml
<style>
timingDiagram {
  .review {
    LineThickness 3
    FontSize 19
    FontName Monospaced
  }
  concise {
    .review {
      BackgroundColor #d8f2e9
      LineColor #176654
    }
  }
  note {
    BackgroundColor #f5ebcd
  }
}
</style>
concise "Seal state" as Seal <<review>>
binary "Interlock" as Lock
@0
Seal is Waiting
Lock is low
@4
Seal is Checked
Lock is high
note top of Seal : Record sealed
@8
@enduml
