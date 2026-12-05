package com.teampulse.backend.service;

import com.teampulse.backend.dto.messaging.UnifiedEvent;
import com.teampulse.backend.dto.request.TaskCreateRequest;
import com.teampulse.backend.dto.request.TaskStatusUpdateRequest;
import com.teampulse.backend.dto.request.TaskUpdateRequest;
import com.teampulse.backend.dto.response.TaskResponse;
import com.teampulse.backend.enums.EntityType;
import com.teampulse.backend.enums.NotificationType;
import com.teampulse.backend.enums.TaskStatus;
import com.teampulse.backend.enums.WorkspaceMemberRole;
import com.teampulse.backend.event.TaskAssignedEvent;
import com.teampulse.backend.event.TaskCompletedEvent;
import com.teampulse.backend.exception.BadRequestException;
import com.teampulse.backend.exception.ResourceNotFoundException;
import com.teampulse.backend.exception.UnauthorizedAccessException;
import com.teampulse.backend.mapper.TaskMapper;
import com.teampulse.backend.model.*;
import com.teampulse.backend.repository.TaskRepository;
import com.teampulse.backend.repository.UserRepository;
import com.teampulse.backend.repository.WorkspaceMemberRepository;
import com.teampulse.backend.repository.WorkspaceRepository;
import com.teampulse.backend.security.utils.EmailUtils;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
@Transactional(rollbackFor = Exception.class)
public class TaskService {

	private final TaskRepository taskRepository;
	private final WorkspaceRepository workspaceRepository;
	private final WorkspaceMemberRepository workspaceMemberRepository;
	private final UserRepository userRepository;
	private final TaskMapper taskMapper;
	private final ActivityLogService activityLogService;
	private final ApplicationEventPublisher eventPublisher;
	private final NotificationService notificationService;
	private final RedisEventPublisherService redisEventPublisherService;

	public TaskResponse createTask(UUID workspaceId, String creatorEmail, TaskCreateRequest request) {
		if (workspaceId == null)
			throw new BadRequestException("Workspace ID cannot be null");

		Workspace workspace = workspaceRepository.findForMembershipChange(workspaceId)
				.orElseThrow(() -> new ResourceNotFoundException("Workspace not found with ID: " + workspaceId));

		WorkspaceMember member = getWorkspaceMemberOrThrow(workspaceId, creatorEmail);
		if (member.getRole() == WorkspaceMemberRole.VIEWER)
			throw new UnauthorizedAccessException("Viewer role not allowed to create tasks");

		User creator = userRepository.findByEmail(creatorEmail)
				.orElseThrow(() -> new ResourceNotFoundException("Creator user profile not found"));

		Task task = new Task();
		task.setWorkspace(workspace);
		task.setCreator(creator);
		task.setTitle(request.getTitle());
		task.setDescription(request.getDescription());
		task.setPriority(request.getPriority());
		task.setStatus(TaskStatus.TODO);

		if (request.getAssigneeId() != null) {
			User assignee = validateAndGetAssignee(workspaceId, request.getAssigneeId());
			task.setAssignee(assignee);
		}

		Task savedTask = taskRepository.saveAndFlush(task);

		String logDescription = String.format("%s created task '%s'", getSafeFullName(creator), savedTask.getTitle());
		activityLogService.logActivity(workspaceId, creator.getId(), savedTask.getId(), "TASK_CREATED", logDescription);

		if (savedTask.getAssignee() != null) {
			String assignLog = String.format("%s assigned task '%s' to %s",
					getSafeFullName(creator), savedTask.getTitle(), getSafeFullName(savedTask.getAssignee()));
			activityLogService.logActivity(workspaceId, creator.getId(), savedTask.getId(), "TASK_ASSIGNED", assignLog);

			eventPublisher.publishEvent(new TaskAssignedEvent(this, savedTask, savedTask.getAssignee(), creator, false));
		}

		return taskMapper.toResponse(savedTask);
	}

	@Transactional(readOnly = true)
	public Page<TaskResponse> getWorkspaceTasks(UUID workspaceId, String email, Pageable pageable) {
		validateWorkspaceMembership(workspaceId, email, "You don't have access to this workspace's tasks!");

		return taskRepository.findByWorkspaceId(workspaceId, pageable)
				.map(taskMapper::toResponse);
	}

	@Transactional(readOnly = true)
	public TaskResponse getTaskById(UUID taskId, String email) {
		if (taskId == null)
			throw new BadRequestException("Task ID cannot be null");

		Task task = taskRepository.findById(taskId)
				.orElseThrow(() -> new ResourceNotFoundException("Task not found with ID: " + taskId));

		validateWorkspaceMembership(task.getWorkspace().getId(), email, "You don't have access to view this task!");

		return taskMapper.toResponse(task);
	}

	public TaskResponse updateTask(UUID taskId, String email, TaskUpdateRequest request) {
		if (taskId == null)
			throw new BadRequestException("Task ID cannot be null");

		Task task = taskRepository.findById(taskId)
				.orElseThrow(() -> new ResourceNotFoundException("Task not found with ID: " + taskId));

		workspaceRepository.findForMembershipChange(task.getWorkspace().getId())
				.orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));

		if (request.getVersion() != null && !task.getVersion().equals(request.getVersion())) {
			throw new org.springframework.orm.ObjectOptimisticLockingFailureException(Task.class, taskId);
		}

		UUID workspaceId = task.getWorkspace().getId();
		WorkspaceMember member = getWorkspaceMemberOrThrow(workspaceId, email);

		if (member.getRole() == WorkspaceMemberRole.VIEWER)
			throw new UnauthorizedAccessException("Viewer role not allowed to update tasks");

		boolean isAdmin = member.getRole() == WorkspaceMemberRole.ADMIN;
		boolean isCreator = task.getCreator() != null && task.getCreator().getEmail() != null && task.getCreator().getEmail().equals(email);
		boolean isAssignee = task.getAssignee() != null && task.getAssignee().getEmail() != null && task.getAssignee().getEmail().equals(email);

		if (!isAdmin && !isCreator && !isAssignee)
			throw new UnauthorizedAccessException("Only workspace ADMINs, the task creator, or the assignee can update this task!");

		User currentUser = member.getUser();
		final TaskStatus oldStatus = task.getStatus();
		final User oldAssignee = task.getAssignee();

		boolean isDetailsChanged = !task.getTitle().equals(request.getTitle())
				|| (request.getDescription() != null && !request.getDescription().equals(task.getDescription()))
				|| (request.getDescription() == null && task.getDescription() != null)
				|| task.getPriority() != request.getPriority();

		task.setTitle(request.getTitle());
		task.setDescription(request.getDescription());
		task.setPriority(request.getPriority());
		task.setStatus(request.getStatus());

		if (request.getAssigneeId() != null) {
			User assignee = validateAndGetAssignee(workspaceId, request.getAssigneeId());
			task.setAssignee(assignee);
		} else {
			task.setAssignee(null);
		}

		Task updatedTask = taskRepository.saveAndFlush(task);

		if (isDetailsChanged) {
			String logDescription = String.format("%s updated details for task '%s'",
					getSafeFullName(currentUser), updatedTask.getTitle());
			activityLogService.logActivity(workspaceId, currentUser.getId(), updatedTask.getId(), "TASK_UPDATED", logDescription);

			User creator = updatedTask.getCreator();
			User assignee = updatedTask.getAssignee();

			if (creator != null && !creator.getEmail().equalsIgnoreCase(email)) {
				String msgCreator = String.format("%s updated details for task '%s'.", getSafeFullName(currentUser), updatedTask.getTitle());
				notifyUserAndPublish(creator, currentUser, updatedTask, msgCreator, NotificationType.TASK_UPDATED, "UPDATED");
			}
			if (assignee != null && !assignee.getEmail().equalsIgnoreCase(email) && (creator == null || !assignee.getId().equals(creator.getId()))) {
				String msgAssignee = String.format("%s updated details for task '%s' assigned to you.", getSafeFullName(currentUser), updatedTask.getTitle());
				notifyUserAndPublish(assignee, currentUser, updatedTask, msgAssignee, NotificationType.TASK_UPDATED, "UPDATED");
			}
		}

		checkAndTriggerStatusEvents(updatedTask, oldStatus, currentUser);

		if (updatedTask.getAssignee() != null && (oldAssignee == null || !oldAssignee.getId().equals(updatedTask.getAssignee().getId()))) {
			String logType = oldAssignee == null ? "TASK_ASSIGNED" : "TASK_REASSIGNED";
			String actionText = oldAssignee == null ? "assigned task" : "reassigned task";
			String logDesc = String.format("%s %s '%s' to %s",
					getSafeFullName(currentUser), actionText, updatedTask.getTitle(), getSafeFullName(updatedTask.getAssignee()));
			activityLogService.logActivity(workspaceId, currentUser.getId(), updatedTask.getId(), logType, logDesc);

			eventPublisher.publishEvent(new TaskAssignedEvent(this, updatedTask, updatedTask.getAssignee(), currentUser, true));
		}

		return taskMapper.toResponse(updatedTask);
	}

	public TaskResponse updateTaskStatus(UUID taskId, String email, TaskStatusUpdateRequest request) {
		if (taskId == null)
			throw new BadRequestException("Task ID cannot be null");

		Task task = taskRepository.findById(taskId)
				.orElseThrow(() -> new ResourceNotFoundException("Task not found with ID: " + taskId));

		workspaceRepository.findForMembershipChange(task.getWorkspace().getId())
				.orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));

		WorkspaceMember member = getWorkspaceMemberOrThrow(task.getWorkspace().getId(), email);

		if (member.getRole() == WorkspaceMemberRole.VIEWER)
			throw new UnauthorizedAccessException("Viewer role not allowed to change task status");

		boolean isAdmin = member.getRole() == WorkspaceMemberRole.ADMIN;
		boolean isCreator = task.getCreator() != null && task.getCreator().getEmail() != null && task.getCreator().getEmail().equals(email);
		boolean isAssignee = task.getAssignee() != null && task.getAssignee().getEmail() != null && task.getAssignee().getEmail().equals(email);

		if (!isAdmin && !isCreator && !isAssignee)
			throw new UnauthorizedAccessException("Only workspace ADMINs, the task creator, or the assignee can update task status!");

		User currentUser = member.getUser();
		TaskStatus oldStatus = task.getStatus();
		task.setStatus(request.getStatus());

		Task updatedTask = taskRepository.saveAndFlush(task);

		checkAndTriggerStatusEvents(updatedTask, oldStatus, currentUser);

		return taskMapper.toResponse(updatedTask);
	}

	public void deleteTask(UUID taskId, String email) {
		if (taskId == null)
			throw new BadRequestException("Task ID cannot be null");

		Task task = taskRepository.findById(taskId)
				.orElseThrow(() -> new ResourceNotFoundException("Task not found with ID: " + taskId));

		workspaceRepository.findForMembershipChange(task.getWorkspace().getId())
				.orElseThrow(() -> new ResourceNotFoundException("Workspace not found"));

		WorkspaceMember member = getWorkspaceMemberOrThrow(task.getWorkspace().getId(), email);

		if (member.getRole() == WorkspaceMemberRole.VIEWER)
			throw new UnauthorizedAccessException("Viewer role not allowed to delete tasks");

		boolean isAdmin = member.getRole() == WorkspaceMemberRole.ADMIN;
		boolean isCreator = task.getCreator() != null && task.getCreator().getEmail() != null && task.getCreator().getEmail().equals(email);

		if (!isAdmin && !isCreator)
			throw new UnauthorizedAccessException("Only workspace ADMINs or the task creator can delete this task!");

		User currentUser = userRepository.findByEmail(email).orElseThrow(() -> new ResourceNotFoundException("User not found"));

		User creator = task.getCreator();
		User assignee = task.getAssignee();

		if (creator != null && !creator.getEmail().equalsIgnoreCase(email)) {
			String msgCreator = String.format("Task '%s' was deleted by %s.", task.getTitle(), getSafeFullName(currentUser));
			notifyUserAndPublish(creator, currentUser, task, msgCreator, NotificationType.TASK_DELETED, "DELETED");
		}

		if (assignee != null && !assignee.getEmail().equalsIgnoreCase(email) && (creator == null || !assignee.getId().equals(creator.getId()))) {
			String msgAssignee = String.format("Task '%s' assigned to you was deleted by %s.", task.getTitle(), getSafeFullName(currentUser));
			notifyUserAndPublish(assignee, currentUser, task, msgAssignee, NotificationType.TASK_DELETED, "DELETED");
		}

		taskRepository.delete(task);

		String logDescription = String.format("%s deleted task '%s'", getSafeFullName(currentUser), task.getTitle());
		activityLogService.logActivity(task.getWorkspace().getId(), currentUser.getId(), taskId, "TASK_DELETED", logDescription);
	}

	private void validateWorkspaceMembership(UUID workspaceId, String email, String exceptionMessage) {
		boolean isMember = workspaceMemberRepository.existsByWorkspaceIdAndUserEmail(workspaceId, email);
		if (!isMember) {
			throw new UnauthorizedAccessException(exceptionMessage);
		}
	}

	private WorkspaceMember getWorkspaceMemberOrThrow(UUID workspaceId, String email) {
		return workspaceMemberRepository.findByWorkspaceIdAndUserEmail(workspaceId, email)
				.orElseThrow(() -> new UnauthorizedAccessException("Access denied. You are not a member of this workspace."));
	}

	private User validateAndGetAssignee(UUID workspaceId, UUID assigneeId) {
		if (assigneeId == null) {
			throw new BadRequestException("Assignee ID cannot be null");
		}

		User assignee = userRepository.findById(assigneeId)
				.orElseThrow(() -> new ResourceNotFoundException("Assignee user not found with ID: " + assigneeId));

		boolean isAssigneeMember = workspaceMemberRepository.existsById(new WorkspaceMemberId(workspaceId, assigneeId));

		if (!isAssigneeMember) {
			throw new BadRequestException("The assigned user is not a member of this workspace!");
		}
		return assignee;
	}

	private void checkAndTriggerStatusEvents(Task task, TaskStatus oldStatus, User actor) {
		if (task.getStatus() != oldStatus) {
			if (task.getStatus() == TaskStatus.DONE) {
				String logDescription = String.format("%s completed task '%s'", getSafeFullName(actor), task.getTitle());
				activityLogService.logActivity(task.getWorkspace().getId(), actor.getId(), task.getId(), "TASK_COMPLETED", logDescription);

				triggerTaskCompletedEvent(task, actor);
			} else {
				activityLogService.logActivity(
						task.getWorkspace().getId(),
						actor.getId(),
						task.getId(),
						"TASK_STATUS_CHANGED",
						String.format("%s moved task '%s' from %s to %s", getSafeFullName(actor), task.getTitle(), oldStatus, task.getStatus())
				);

				User creator = task.getCreator();
				User assignee = task.getAssignee();
				String actorName = getSafeFullName(actor);
				String msg = String.format("%s moved task '%s' to %s.", actorName, task.getTitle(), task.getStatus());

				if (creator != null && !creator.getId().equals(actor.getId())) {
					notifyUserAndPublish(creator, actor, task, msg, NotificationType.TASK_STATUS_CHANGED, "STATUS_CHANGED");
				}
				if (assignee != null && !assignee.getId().equals(actor.getId()) && (creator == null || !assignee.getId().equals(creator.getId()))) {
					notifyUserAndPublish(assignee, actor, task, msg, NotificationType.TASK_STATUS_CHANGED, "STATUS_CHANGED");
				}
			}
		}
	}

	private void triggerTaskCompletedEvent(Task completedTask, User actor) {
		eventPublisher.publishEvent(new TaskCompletedEvent(this, completedTask, actor));
	}

	private void notifyUserAndPublish(User recipient, User actor, Task task, String message, NotificationType notifyType, String redisAction) {
		if (recipient == null || actor == null || recipient.getId().equals(actor.getId())) {
			return;
		}
		if (!workspaceMemberRepository.existsByWorkspaceIdAndUserEmail(task.getWorkspace().getId(), recipient.getEmail())) {
			return;
		}

		Notification notification = notificationService.createNotification(recipient, notifyType, EntityType.TASK, task.getId(), message);

		UnifiedEvent realTimeEvent = UnifiedEvent.builder()
				.eventId(UUID.randomUUID())
				.type("TASK")
				.action(redisAction)
				.recipientId(recipient.getId())
				.senderId(actor.getId())
				.entityType(EntityType.TASK.name())
				.entityId(task.getId().toString())
				.payload(Map.of(
						"notificationId", notification.getId().toString(),
						"taskTitle", task.getTitle(),
						"workspaceId", task.getWorkspace().getId().toString(),
						"actorName", getSafeFullName(actor),
						"message", message
				))
				.timestamp(Instant.now())
				.build();

		redisEventPublisherService.publish(realTimeEvent);
	}

	private String getSafeFullName(User user) {
		if (user == null) return "Unknown User";
		String firstName = user.getFirstName() != null ? user.getFirstName().trim() : "";
		String lastName = user.getLastName() != null ? user.getLastName().trim() : "";
		String fullName = (firstName + " " + lastName).trim();
		return !fullName.isEmpty() ? fullName : (user.getEmail() != null ? user.getEmail() : "Unknown User");
	}
}