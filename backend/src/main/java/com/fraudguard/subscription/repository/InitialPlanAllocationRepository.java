package com.fraudguard.subscription.repository;
import com.fraudguard.subscription.entity.InitialPlanAllocation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface InitialPlanAllocationRepository extends JpaRepository<InitialPlanAllocation,UUID> { }
