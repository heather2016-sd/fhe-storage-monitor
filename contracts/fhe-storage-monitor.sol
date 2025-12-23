pragma solidity ^0.8.24;

import { FHE, euint32, externalEuint32 } from "@fhevm/solidity/lib/FHE.sol";
import { ZamaEthereumConfig } from "@fhevm/solidity/config/ZamaConfig.sol";

contract FHEStorageMonitor is ZamaEthereumConfig {
    
    // Encrypted storage metrics structure
    struct StorageMetrics {
        euint32 encryptedStorageAmount; // Encrypted storage amount
        uint32 healthScore;             // Node health score
        bool faultWarning;              // Fault warning flag
        uint256 timestamp;              // Timestamp of last update
    }
    
    // Node information structure
    struct NodeInfo {
        address nodeAddress;            // Node address
        string nodeID;                  // Unique node identifier
        StorageMetrics metrics;         // Storage metrics
        bool isActive;                  // Node active status
    }
    
    // Mapping from node ID to node information
    mapping(string => NodeInfo) public nodes;
    
    // Array of node IDs for iteration
    string[] public nodeIds;
    
    // Event for node registration
    event NodeRegistered(string indexed nodeID, address indexed nodeAddress);
    
    // Event for storage metrics update
    event StorageMetricsUpdated(string indexed nodeID, uint256 timestamp);
    
    // Event for fault warning triggered
    event FaultWarningTriggered(string indexed nodeID, uint256 timestamp);
    
    // Constructor initializes FHE configuration
    constructor() ZamaEthereumConfig() {
    }
    
    // Register a new storage node
    function registerNode(
        string calldata nodeID,
        externalEuint32 encryptedStorageAmount,
        bytes calldata inputProof,
        uint32 healthScore
    ) external {
        // Check if node ID already exists
        require(nodes[nodeID].nodeAddress == address(0), "Node ID already exists");
        
        // Validate encrypted input
        require(FHE.isInitialized(FHE.fromExternal(encryptedStorageAmount, inputProof)), "Invalid encrypted input");
        
        // Create new node information
        nodes[nodeID] = NodeInfo({
            nodeAddress: msg.sender,
            nodeID: nodeID,
            metrics: StorageMetrics({
                encryptedStorageAmount: FHE.fromExternal(encryptedStorageAmount, inputProof),
                healthScore: healthScore,
                faultWarning: false,
                timestamp: block.timestamp
            }),
            isActive: true
        });
        
        // Allow this contract to use the encrypted value
        FHE.allowThis(nodes[nodeID].metrics.encryptedStorageAmount);
        
        // Make the encrypted value publicly decryptable
        FHE.makePubliclyDecryptable(nodes[nodeID].metrics.encryptedStorageAmount);
        
        // Add node ID to array
        nodeIds.push(nodeID);
        
        // Emit node registration event
        emit NodeRegistered(nodeID, msg.sender);
    }
    
    // Update storage metrics for a node
    function updateStorageMetrics(
        string calldata nodeID,
        externalEuint32 encryptedStorageAmount,
        bytes calldata inputProof,
        uint32 healthScore
    ) external {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        // Check if caller is the node owner
        require(msg.sender == nodes[nodeID].nodeAddress, "Only node owner can update metrics");
        
        // Validate encrypted input
        require(FHE.isInitialized(FHE.fromExternal(encryptedStorageAmount, inputProof)), "Invalid encrypted input");
        
        // Update storage metrics
        nodes[nodeID].metrics.encryptedStorageAmount = FHE.fromExternal(encryptedStorageAmount, inputProof);
        nodes[nodeID].metrics.healthScore = healthScore;
        nodes[nodeID].metrics.timestamp = block.timestamp;
        
        // Check if fault warning should be triggered
        if (healthScore < 50) {
            nodes[nodeID].metrics.faultWarning = true;
            emit FaultWarningTriggered(nodeID, block.timestamp);
        } else {
            nodes[nodeID].metrics.faultWarning = false;
        }
        
        // Emit storage metrics update event
        emit StorageMetricsUpdated(nodeID, block.timestamp);
    }
    
    // Get encrypted storage amount for a node
    function getEncryptedStorageAmount(string calldata nodeID) external view returns (euint32) {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        return nodes[nodeID].metrics.encryptedStorageAmount;
    }
    
    // Get health score for a node
    function getHealthScore(string calldata nodeID) external view returns (uint32) {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        return nodes[nodeID].metrics.healthScore;
    }
    
    // Check if fault warning is triggered for a node
    function isFaultWarningTriggered(string calldata nodeID) external view returns (bool) {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        return nodes[nodeID].metrics.faultWarning;
    }
    
    // Get all node IDs
    function getAllNodeIds() external view returns (string[] memory) {
        return nodeIds;
    }
    
    // Check if a node is active
    function isNodeActive(string calldata nodeID) external view returns (bool) {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        return nodes[nodeID].isActive;
    }
    
    // Deactivate a node
    function deactivateNode(string calldata nodeID) external {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        // Check if caller is the node owner
        require(msg.sender == nodes[nodeID].nodeAddress, "Only node owner can deactivate node");
        
        nodes[nodeID].isActive = false;
    }
    
    // Activate a node
    function activateNode(string calldata nodeID) external {
        // Check if node exists
        require(nodes[nodeID].nodeAddress != address(0), "Node does not exist");
        // Check if caller is the node owner
        require(msg.sender == nodes[nodeID].nodeAddress, "Only node owner can activate node");
        
        nodes[nodeID].isActive = true;
    }
    
    // Check if the contract is available
    function isAvailable() public pure returns (bool) {
        return true;
    }
}