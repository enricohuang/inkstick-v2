class Reception
class Ledger
class Vault

Reception -[#358367,dashed,thickness=3]-> Ledger: Record the return
Ledger <-[#7652a1]- Vault: Acknowledge the entry
Reception -[hidden]-> Vault: Invisible placement constraint
