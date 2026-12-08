package com.fraudguard.ingestion.service;
import com.fraudguard.ingestion.dto.request.MerchantConnectionRequests.*;
import com.fraudguard.ingestion.dto.response.MerchantConnectionResponses.*;
import java.util.*;
public interface MerchantConnectionService {
    List<Connection> list(UUID actor,UUID session,UUID workspace,int page,int size);
    Connection get(UUID actor,UUID session,UUID workspace,UUID id);
    Issued create(UUID actor,UUID session,UUID workspace,Create request);
    Connection status(UUID actor,UUID session,UUID workspace,UUID id,Status request);
    Issued rotate(UUID actor,UUID session,UUID workspace,UUID id,Rotate request);
}
