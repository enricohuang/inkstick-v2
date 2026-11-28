@startuml
title Book circulation
class Reader
class Loan
class Copy
Reader --> Loan : "borrower" opens > "open loans"
Loan <-- Copy : < records
@enduml
