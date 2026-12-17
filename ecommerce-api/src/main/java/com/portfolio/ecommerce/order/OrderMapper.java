package com.portfolio.ecommerce.order;

import com.portfolio.ecommerce.order.dto.OrderItemResponse;
import com.portfolio.ecommerce.order.dto.OrderResponse;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingConstants;

@Mapper(componentModel = MappingConstants.ComponentModel.SPRING)
public interface OrderMapper {

    @Mapping(source = "user.email", target = "userEmail")
    OrderResponse toResponse(Order order);

    @Mapping(source = "product.id", target = "productId")
    OrderItemResponse toItemResponse(OrderItem item);
}
