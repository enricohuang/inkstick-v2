@startuml
title Tool lending access
skinparam ClassAttributeIconSize 18
<style>
visibilityIcon {
  LineColor Navy
  private {
    BackgroundColor LightBlue
  }
}
</style>
skinparam IconProtectedColor ForestGreen
class Counter {
  + receiptNumber : Integer
  - issueCopy()
  # reconcile()
}
class Ledger
Counter *-- Ledger : - record the return
@enduml
