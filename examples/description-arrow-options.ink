component "Intake desk" as Intake
component "Receipt ledger" as Ledger
component "Long-term records" as Archive

Intake -[#358367,dashed;#7652a1,dotted,thickness=3]-> Ledger: File receipt
Ledger -[bold;#365eaa]-> Archive: Retain signed copy
