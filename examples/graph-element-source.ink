@startuml
title Dispatch checklist

hide WorkSheet
remove Archive

class Intake
class "Review worksheet" as WorkSheet
class Archive
class Receipt

Intake -- WorkSheet : prepares draft
Intake -- Archive : consults archive
Intake -- Receipt : issues receipt
@enduml
